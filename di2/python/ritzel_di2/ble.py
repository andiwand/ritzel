"""Optional read-only Bleak transport. Run all methods on one asyncio event loop."""

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field

from bleak import BleakClient, BleakScanner
from bleak.exc import BleakError

from . import Session, Snapshot, _native, uuid


class LinkError(Exception):
    """Sanitized failure. Backend exceptions may include private device identifiers."""


@dataclass(frozen=True, repr=False)
class Choice:
    """Only show the local name to the owner during device selection."""

    name: str | None
    _device: object = field(repr=False)


async def scan(timeout: float = 5) -> list[Choice]:
    """List nearby candidates. The caller must choose their own bike before connecting."""
    try:
        devices = await BleakScanner.discover(
            timeout=timeout, service_uuids=[_native.advertisement(), uuid("gears")[0]]
        )
    except Exception:
        raise LinkError("Bluetooth scan failed") from None
    return [Choice(device.name, device) for device in devices]


class Bike:
    """Use as an async context manager. No automatic pairing, retries or writes."""

    def __init__(self):
        self._session = Session()
        self._client = None
        self._pending_release = None
        self._observers = set()
        self._lock = asyncio.Lock()

    @property
    def snapshot(self) -> Snapshot:
        return self._session.snapshot

    def observe(self, callback: Callable[[Snapshot], None]) -> Callable[[], None]:
        callback(self.snapshot)
        self._observers.add(callback)
        return lambda: self._observers.discard(callback)

    def _emit(self, state: Snapshot):
        for callback in tuple(self._observers):
            callback(state)

    def _lost(self, client):
        if client is self._pending_release:
            self._pending_release = None
        if client is self._client:
            self._client = None
            self._emit(self._session.disconnect())

    async def connect(self, choice: Choice) -> Snapshot:
        if not isinstance(choice, Choice):
            raise TypeError("Select a result from scan()")
        async with self._lock:
            if self._client is not None or self._pending_release is not None:
                raise LinkError("Disconnect before selecting another bike")
            self._session = Session()
            self._emit(self._session.connect())
            client = None
            try:
                client = BleakClient(choice._device, disconnected_callback=self._lost)
                self._client = client
                async with asyncio.timeout(20):
                    await client.connect()
                    if client is not self._client:
                        raise LinkError("Disconnected during discovery")
                    await self._discover(client)
                    if client is not self._client:
                        raise LinkError("Disconnected during discovery")
                return self.snapshot
            except asyncio.CancelledError:
                await self._release(client, self._session.disconnect())
                raise
            except Exception:
                # The OS may already have notified us of a disconnect during discovery.
                failure = self.snapshot
                if failure.phase in ("connecting", "connected"):
                    failure = self._session.failed()
                await self._release(client, failure)
                if failure.phase == "wrongDevice":
                    raise LinkError("Unsupported device") from None
                raise LinkError("Bluetooth connection failed") from None

    async def _discover(self, client):
        for key in ("gears", "battery", "model", "firmware"):
            if client is not self._client:
                return
            service_id, characteristic_id = uuid(key)
            service = client.services.get_service(service_id)
            item = service.get_characteristic(characteristic_id) if service else None
            properties = set(item.properties) if item else set()
            notify = key in ("gears", "battery") and bool({"notify", "indicate"} & properties)
            readable = "read" in properties
            if key == "gears":
                if not (notify or readable):
                    self._session.unsupported()
                    raise LinkError("Unsupported device")
                self._emit(self._session.ready())

            def receive(_, value, reading=key, *, initial=False):
                if client is self._client:
                    self._emit(self._session.receive(reading, value, initial=initial))

            if notify:
                try:
                    await client.start_notify(item, receive)
                except (BleakError, OSError):
                    notify = False
                    if key == "gears" and not readable:
                        raise
            if readable and client is self._client:
                try:
                    value = await client.read_gatt_char(item)
                except (BleakError, OSError):
                    if key == "gears" and not notify:
                        raise
                else:
                    receive(item, value, initial=True)

    async def _release(self, client, state):
        # Ignore late readings, but retain the handle if disconnect fails or is cancelled.
        self._client = None
        self._pending_release = client
        try:
            if client is not None:
                async with asyncio.timeout(10):
                    await client.disconnect()
                if client.is_connected:
                    raise LinkError("Bluetooth still connected")
                self._pending_release = None
        except Exception:
            raise LinkError("Check Bluetooth disconnection") from None
        finally:
            self._emit(state)

    async def disconnect(self):
        async with self._lock:
            await self._release(self._client or self._pending_release, self._session.disconnect())

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        try:
            await self.disconnect()
        finally:
            self._observers.clear()
