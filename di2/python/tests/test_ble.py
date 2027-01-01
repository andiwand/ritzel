import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from ritzel_di2 import ble, uuid


class Client:
    def __init__(self, device, disconnected_callback):
        self.lost = disconnected_callback
        self.services = self
        self.handlers = {}
        self.is_connected = False
        self.disconnect = AsyncMock()
        device.client = self

    async def connect(self):
        pass

    def get_service(self, key):
        return self

    def get_characteristic(self, key):
        if key == uuid("gears")[1]:
            return SimpleNamespace(properties=["notify"], key="gears")
        if key == uuid("battery")[1]:
            return SimpleNamespace(properties=["read", "notify"], key="battery")

    async def read_gatt_char(self, item):
        return bytearray([85])

    async def start_notify(self, item, callback):
        self.handlers[item.key] = callback


class TransportTest(unittest.IsolatedAsyncioTestCase):
    async def test_scan_error_hides_identifiers(self):
        with patch.object(ble.BleakScanner, "discover", side_effect=OSError("private-id")):
            with self.assertRaisesRegex(ble.LinkError, "^Bluetooth scan failed$"):
                await ble.scan()

    @patch.object(ble, "BleakClient", Client)
    async def test_disconnect_during_discovery_clears_state(self):
        async def drop(client, item, callback):
            client.lost(client)

        choice = ble.Choice(None, SimpleNamespace())
        async with ble.Bike() as bike:
            with patch.object(Client, "start_notify", drop):
                with self.assertRaises(ble.LinkError):
                    await bike.connect(choice)
            self.assertEqual(bike.snapshot.phase, "idle")
            self.assertEqual(bike.snapshot.problem, "none")
            choice._device.client.disconnect.assert_awaited_once()
            self.assertEqual((await bike.connect(choice)).battery, 85)

    @patch.object(ble, "BleakClient", Client)
    async def test_observe_reconnect_and_context_exit(self):
        device = SimpleNamespace(name="private")
        with patch.object(ble.BleakScanner, "discover", AsyncMock(return_value=[device])) as discover:
            choice, = await ble.scan()
            self.assertIn("000018ff-5348-494d-414e-4f5f424c4500", discover.call_args.kwargs["service_uuids"])
        self.assertNotIn("private", repr(choice))
        async with ble.Bike() as bike:
            events = []
            unsubscribe = bike.observe(events.append)
            snapshot = await bike.connect(choice)
            self.assertEqual(snapshot.battery, 85)
            old = device.client
            old.handlers["battery"](None, b"\x00")
            self.assertEqual(events[-1].battery, 0)
            old.lost(old)
            self.assertEqual(events[-1].phase, "idle")
            await bike.connect(choice)
            old.handlers["battery"](None, b"\x00")
            old.lost(old)
            self.assertEqual(bike.snapshot.battery, 85)
            unsubscribe()
        device.client.disconnect.assert_awaited_once()
        self.assertIsNone(bike.snapshot.battery)
        self.assertEqual(events[-1].phase, "connected")

    @patch.object(ble, "BleakClient", Client)
    async def test_unconfirmed_disconnect_blocks_reconnect_and_can_be_retried(self):
        choice = ble.Choice(None, SimpleNamespace())
        async with ble.Bike() as bike:
            await bike.connect(choice)
            client = choice._device.client
            client.disconnect.side_effect = OSError("private")
            with self.assertRaisesRegex(ble.LinkError, "^Check Bluetooth disconnection$"):
                await bike.disconnect()
            client.handlers["battery"](None, b"\x05")
            self.assertIsNone(bike.snapshot.battery)
            with self.assertRaisesRegex(ble.LinkError, "Disconnect before"):
                await bike.connect(choice)
            client.disconnect.side_effect = None
            client.is_connected = True
            with self.assertRaisesRegex(ble.LinkError, "Check Bluetooth"):
                await bike.disconnect()
            client.is_connected = False
            await bike.disconnect()
            self.assertEqual(client.disconnect.await_count, 3)
            self.assertEqual((await bike.connect(choice)).battery, 85)

    @patch.object(ble, "BleakClient", Client)
    async def test_wrong_device_and_cancellation(self):
        choice = ble.Choice(None, SimpleNamespace())
        bike = ble.Bike()
        with patch.object(Client, "get_characteristic", return_value=None):
            with self.assertRaisesRegex(ble.LinkError, "Unsupported device"):
                await bike.connect(choice)
        self.assertEqual(bike.snapshot.phase, "wrongDevice")
        choice._device.client.disconnect.assert_awaited_once()
        with patch.object(Client, "connect", side_effect=asyncio.CancelledError):
            with self.assertRaises(asyncio.CancelledError):
                await bike.connect(choice)
        choice._device.client.disconnect.assert_awaited_once()
        self.assertEqual(bike.snapshot.phase, "idle")

    @patch.object(ble, "BleakClient", Client)
    async def test_independent_gear_and_shifter_reads(self):
        cells = bytes.fromhex("061112000007")
        gears = bytes(5) + bytes([5, 12]) + bytes(10)

        async def read(client, item):
            client.handlers[item.key](item, notification)
            return initial

        gear = SimpleNamespace(properties=["read", "notify"], key="gears")
        for notification, initial, rear, left in [
            (gears, cells, 5, "high"),
            (cells, gears, 5, "high"),
            (cells, bytes.fromhex("061112000000"), None, "high"),
            (bytes(17), gears, 5, None),
            (bytes(6), cells, None, "high"),
        ]:
            async with ble.Bike() as bike:
                with patch.object(Client, "get_characteristic", side_effect=[gear, None, None, None]), \
                        patch.object(Client, "read_gatt_char", read):
                    state = await bike.connect(ble.Choice(None, SimpleNamespace()))
                self.assertEqual(state.rear and state.rear.number, rear)
                self.assertEqual(state.left_cell, left)

    @patch.object(ble, "BleakClient", Client)
    async def test_notification_wins_over_delayed_read(self):
        async def read(client, item):
            client.handlers[item.key](item, b"\x00")
            return b"\x55"

        async with ble.Bike() as bike:
            with patch.object(Client, "read_gatt_char", read):
                snapshot = await bike.connect(ble.Choice(None, SimpleNamespace()))
            self.assertEqual(snapshot.battery, 0)
