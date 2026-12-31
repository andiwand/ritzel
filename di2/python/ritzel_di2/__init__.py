"""Offline, read-only Di2 sessions. Import ritzel_di2.ble separately for Bluetooth."""

from dataclasses import dataclass
import json
from types import MappingProxyType
from typing import Literal, Mapping

from . import _native

Reading = Literal["battery", "gears", "model", "firmware"]
Scenario = Literal["ride", "lowBattery", "missing", "disconnected", "failure", "wrongDevice", "badPacket"]
_READINGS = ("battery", "gears", "model", "firmware")
_SCENARIOS = ("ride", "lowBattery", "missing", "disconnected", "failure", "wrongDevice", "badPacket")
_PHASES = ("idle", "connecting", "connected", "wrongDevice", "connectionFailed")
_PROBLEMS = ("none", "outOfOrder", "invalidLength", "invalidValue")


def uuid(reading: Reading) -> tuple[str, str]:
    """Return the service and characteristic UUIDs."""
    event = _READINGS.index(reading) + 6
    return _native.service(event), _native.characteristic(event)


def _freeze(value):
    if isinstance(value, dict):
        return MappingProxyType({key: _freeze(item) for key, item in value.items()})
    if isinstance(value, list):
        return tuple(_freeze(item) for item in value)
    return value


@dataclass(frozen=True)
class Gear:
    number: int
    count: int


@dataclass(frozen=True)
class Snapshot:
    phase: str
    problem: str
    simulated: bool
    battery: int | None
    rear: Gear | None
    unverified_front: Gear | None
    model: str | None
    firmware: str | None
    demo_profile: Mapping[str, object] | None


class Session:
    """One synchronous session per attempt. No Bluetooth access."""

    def __init__(self):
        self._state = _native.State()

    @property
    def snapshot(self) -> Snapshot:
        s = self._state
        return Snapshot(
            _PHASES[s.phase], _PROBLEMS[s.error], bool(s.simulated),
            s.battery if s.has_battery else None,
            Gear(s.rear, s.rear_count) if s.rear else None,
            Gear(s.front, s.front_count) if s.front else None,
            s.model or None, s.firmware or None,
            _freeze(json.loads(s.profile)) if s.profile else None,
        )

    def _apply(self, event: int, value: bytes = b"") -> Snapshot:
        self._state.apply(event, value)
        return self.snapshot

    def connect(self) -> Snapshot:
        return self._apply(1)

    def ready(self) -> Snapshot:
        return self._apply(2)

    def disconnect(self) -> Snapshot:
        return self._apply(3)

    def unsupported(self) -> Snapshot:
        return self._apply(4)

    def failed(self) -> Snapshot:
        return self._apply(5)

    def receive(self, reading: Reading, value: bytes | bytearray | memoryview) -> Snapshot:
        if not isinstance(value, (bytes, bytearray, memoryview)):
            raise TypeError("Expected a characteristic value in bytes")
        return self._apply(_READINGS.index(reading) + 6, bytes(value))

    def simulate(self, scenario: Scenario = "ride") -> Snapshot:
        self._state.simulate(_SCENARIOS.index(scenario) + 1)
        return self.snapshot
