"""One temporary button session using the pinned Swift Click client."""

import asyncio

from ritzel_di2 import PaddleReader, lever_request, parse_setting, read_lever, shifter_slots, uuid

SLOT_WAIT = 5
TAP_TIMEOUT = 60
SETTLE_TIME = 1
LEVER_RESPONSE = "00002af9-5348-494d-414e-4f5f424c4500"
LEVER_COMMAND = "00002afa-5348-494d-414e-4f5f424c4500"


class CheckError(Exception):
    """Only these fixed messages may be displayed."""


class SetupCheck:
    def __init__(self, provider):
        self.provider = provider
        self.link = self.make_link(provider)
        self.finished = asyncio.Event()
        self.error = None
        self.listening = False
        self.lost = False

    def make_link(self, provider):
        from swift_click.ble.di2 import Di2Link

        class QuietLink(Di2Link):
            def notification(link, source):
                if source == self.response:
                    return self.receive
                return lambda *_: None

        return QuietLink(owner=None, router=None)

    def preflight(self, client):
        p = self.provider
        commands = (p.COMMAND_MODE, *p.SESSION_OPENER, *p.SESSION_CLOSER)
        for characteristic, data in commands:
            p.guard_write(characteristic, data)
            entry = client.services.get_characteristic(characteristic)
            if not entry or "write" not in entry.properties:
                raise CheckError("Missing button mode command characteristic.")
        for characteristic in p.RESPONSES:
            entry = client.services.get_characteristic(characteristic)
            if not entry or not {"notify", "indicate"}.intersection(entry.properties):
                raise CheckError("Missing button mode notifications.")

    def fail(self, message):
        self.error = CheckError(message)
        self.finished.set()

    def disconnected(self, _):
        self.lost = True
        self.fail("Lost connection. Discarding the readings.")

    async def close(self, client):
        if self.lost or not client.is_connected:
            raise CheckError("Button session interrupted. Check Bluetooth and shifting.")
        # Swift Click's close helper absorbs errors. Require each exit write to succeed.
        try:
            for characteristic, data in self.provider.SESSION_CLOSER:
                await asyncio.wait_for(self.link.write(client, characteristic, data), timeout=3)
                if self.lost or not client.is_connected:
                    raise CheckError("Connection lost during exit.")
        except Exception:
            raise CheckError("Button mode exit unconfirmed. Check Bluetooth and shifting.") from None
        print("Button mode exit sent.", flush=True)

    async def read(self, client):
        try:
            await self.prepare(client)
        except (CheckError, TimeoutError):
            raise
        except Exception:
            raise CheckError("Preflight failed before button mode.") from None
        # A half-open session can leave shifting paused. Finish opening before closing on cancel.
        opener = asyncio.create_task(asyncio.wait_for(self.link.send_opener(client), timeout=15))
        try:
            try:
                await asyncio.shield(opener)
            except asyncio.CancelledError:
                await asyncio.gather(opener, return_exceptions=True)
                raise
            except Exception:
                raise CheckError("Could not open button mode. No retry.") from None
            if self.lost or not client.is_connected:
                raise CheckError("Connection lost while opening button mode.")
            return await self.collect()
        finally:
            self.listening = False
            closer = asyncio.create_task(self.close(client))
            try:
                await asyncio.shield(closer)
            except asyncio.CancelledError:
                await closer
                raise


class SettingsCheck(SetupCheck):
    """Observe the setup traffic without asking for more data."""

    def __init__(self, provider):
        self.response = provider.FREE_RESPONSE
        super().__init__(provider)
        self.fields = {}
        self.conflicts = set()

    async def prepare(self, client):
        if self.error or not client.is_connected:
            raise CheckError("Connection lost before button mode.")
        self.fields.clear()
        self.conflicts.clear()
        self.listening = True

    def receive(self, _, data):
        if not self.listening or self.error:
            return
        field = parse_setting(bytes(data))
        if field is None:
            return
        name, value = field
        if name in self.conflicts:
            return
        if self.fields.setdefault(name, value) != value:
            del self.fields[name]
            self.conflicts.add(name)

    async def collect(self):
        await asyncio.sleep(SETTLE_TIME)
        if self.error:
            raise self.error
        if not self.fields:
            raise CheckError("No consistent settings received. No file saved.")
        return self.fields.copy()


class ButtonCheck(SetupCheck):
    def __init__(self, provider, *, require_slots=False):
        self.response = provider.PCE_RESPONSE
        super().__init__(provider)
        self.require_slots = require_slots
        self.reader = PaddleReader()
        self.slots = None
        self.codes = {}
        self.notifications = 0

    async def prepare(self, client):
        layouts = set()

        def battery(_, data):
            slots = shifter_slots(bytes(data))
            if slots is not None:
                layouts.add(slots)

        gears = uuid("gears")[1]
        async with asyncio.timeout(15):
            await client.start_notify(gears, battery)
            await asyncio.sleep(SLOT_WAIT)
            await client.stop_notify(gears)
        if self.error or not client.is_connected:
            raise CheckError("Connection lost before button mode.")
        if len(layouts) > 1:
            raise CheckError("Shifter positions changed. Stopped before button mode.")
        self.slots = next(iter(layouts), None)
        if self.require_slots and self.slots is None:
            raise CheckError("Could not identify both levers. Stopped before button mode.")

    def receive(self, _, data):
        if not self.listening or self.error:
            return
        self.notifications += 1
        try:
            tap = self.reader.receive(bytes(data))
        except ValueError:
            self.fail("Conflicting paddle reports. Discarding the readings.")
            return
        if tap is None:
            return
        slot, x, y = tap
        if self.slots and slot not in self.slots:
            self.fail("Unexpected lever slot. Discarding the readings.")
        elif self.codes.setdefault(slot, (x, y)) != (x, y) or len(self.codes) > 2:
            self.fail("Lever or function changed. Discarding the readings.")
        elif len(self.codes) == 2:
            self.finished.set()

    async def collect(self):
        self.listening = True
        if self.slots:
            print("Ready. Sides detected. Tap one paddle per lever, in either order.", flush=True)
        else:
            print("Ready. Sides unknown. Tap left once, then right once.", flush=True)
        try:
            await asyncio.wait_for(self.finished.wait(), timeout=TAP_TIMEOUT)
        except TimeoutError:
            raise CheckError(
                f"Timed out after {self.notifications} notifications and "
                f"{len(self.codes)} of 2 levers. No retry."
            ) from None
        if self.error:
            raise self.error
        return tuple(self.codes[slot] for slot in self.slots or self.codes)


class LeverCheck(ButtonCheck):
    """Match one firmware reply and one complete tap per detected ST-R7170 lever."""

    def __init__(self, provider):
        super().__init__(provider, require_slots=True)
        self.frames = []
        self.version_seen = False
        self.client = None

    async def prepare(self, client):
        if (self.client is not None or self.provider.PCE_COMMAND != LEVER_COMMAND or
                self.response != LEVER_RESPONSE or self.provider.PCE_RESPONSE != self.response):
            raise CheckError("Expected a fresh session and both Shimano lever characteristics.")
        await super().prepare(client)
        self.client = client

    def receive(self, _, data):
        if self.error:
            return
        if data[:3] == bytes.fromhex("33 01 2e"):
            if len(data) != 10 or data[3:6] != bytes.fromhex("44 00 00"):
                self.fail("Unexpected setup firmware. Stopping.")
            elif not self.listening:
                self.version_seen = True
            return
        if not self.listening:
            return
        if data[:3] not in (b"\x33\x41\x18", b"\x33\x41\x22"):
            return
        if len(data) != 10 or data[3] != self.slot:
            self.fail("Unexpected lever response. No retry.")
            return
        if len(self.frames) in (2, 3) and self.is_hold(self.frames[1], data):
            return
        if len(self.frames) >= 4:
            self.fail("Extra lever response. No retry.")
            return
        self.frames.append(bytes(data))
        if len(self.frames) == 4:
            self.finished.set()

    def is_hold(self, press, data):
        if press[2] != 0x18 or data[:4] != press[:4] or data[6:] != press[6:]:
            return False
        x, y = press[4:6]
        return ((x < 32 and data[4:6] == bytes([x + 64, y])) or
                (y < 32 and data[4:6] == bytes([x, y + 64])))

    async def read_side(self, side, slot):
        if self.error or not self.client.is_connected:
            raise CheckError("Connection lost before lever request.")
        request = lever_request(slot)
        if request != bytes([0, 0x13, 0x41, 0x20, slot, 1, 3, 0, 0, 0]):
            raise CheckError("Unexpected lever read request.")
        self.finished.clear()
        self.slot = slot
        self.frames = [request]
        self.listening = True
        try:
            await asyncio.wait_for(self.client.write_gatt_char(self.provider.PCE_COMMAND, request, response=True), 5)
            print(f"Ready. Press one {side} paddle briefly and release.", flush=True)
            await asyncio.wait_for(self.finished.wait(), timeout=90)
        except TimeoutError:
            raise CheckError(f"Timed out on {side} lever after {len(self.frames)-1} replies. No retry.") from None
        finally:
            self.listening = False
        if self.error:
            raise self.error
        values = read_lever(slot, tuple(self.frames))
        if values is None:
            raise CheckError(f"Could not verify {side} lever firmware and assignments.")
        print(f"Verified {side} slot {slot}, firmware 4.3.0, X/Y {values[0]}/{values[1]}.", flush=True)
        return values

    async def collect(self):
        print("Setup firmware reply matches 4.4.0." if self.version_seen else "Setup version not confirmed.")
        left = await self.read_side("left", self.slots[0])
        right = await self.read_side("right", self.slots[1])
        return left, right
