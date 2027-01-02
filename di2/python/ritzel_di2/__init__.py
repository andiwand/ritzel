"""Offline, read-only Di2 sessions. Import ritzel_di2.ble separately for Bluetooth."""

from dataclasses import dataclass
import json
from types import MappingProxyType
from typing import Literal, Mapping

from . import _native
from ._native import PaddleReader, lever_request, read_lever

Reading = Literal["battery", "gears", "model", "firmware"]
Cell = Literal["low", "medium", "high"]
_CELLS = (None, "low", "medium", "high")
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
class SwitchSample:
    function_code: int
    state_code: int


@dataclass(frozen=True)
class SwitchReport:
    slot: int
    switches: tuple[SwitchSample | None, ...]


def parse_setting(payload: bytes) -> tuple[str, str] | None:
    """Return one recognized name and value from a 2AFD notification."""
    return _native.parse_setting(payload)


def parse_unit_reply(reply: bytes) -> tuple[str, str] | None:
    """Decode a Cyclist read tag and its normalized parameters offline."""
    return _native.parse_unit_reply(reply)


def parse_unit_write(command: bytes) -> tuple[str, str] | None:
    """Decode a recorded Cyclist write tag and parameters offline."""
    return _native.parse_unit_write(command)


def parse_front_exchange(request: bytes, parameters: bytes) -> tuple[str, str] | None:
    """Check a recorded front request body and its reply parameters offline."""
    return _native.parse_front_exchange(request, parameters)


def rear_queries() -> tuple[tuple[str, bytes], ...]:
    """Return the fixed rear derailleur read requests in order."""
    return _native.rear_queries()


def parse_rear_response(request: bytes, response: bytes) -> tuple[str, str] | None:
    """Match one 2AF9 response to a supported rear read."""
    return _native.parse_rear_response(request, response)


def shifter_slots(payload: bytes) -> tuple[int, int] | None:
    """Return left and right battery report indices only when both sides are unique."""
    return _native.shifter_slots(payload)


def parse_switch_report(payload: bytes) -> SwitchReport | None:
    """Decode a Shimano 2AF9 event. A slot identifies neither a side nor a saved setting."""
    report = _native.switch_report(payload)
    if report is None:
        return None
    slot, samples = report
    return SwitchReport(slot, tuple(SwitchSample(*s) if s else None for s in samples))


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
    left_cell: Cell | None = None
    right_cell: Cell | None = None
    shift_mode: str | None = None
    chainrings: str | None = None
    cassette: str | None = None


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
            _CELLS[s.left_cell], _CELLS[s.right_cell],
            s.shift_mode or None, s.chainrings or None, s.cassette or None,
        )

    def _apply(self, event: int, value: bytes = b"", initial: bool = False) -> Snapshot:
        self._state.apply(event, value, initial)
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

    def receive(self, reading: Reading, value: bytes | bytearray | memoryview, *, initial: bool = False) -> Snapshot:
        if not isinstance(value, (bytes, bytearray, memoryview)):
            raise TypeError("Expected a characteristic value in bytes")
        return self._apply(_READINGS.index(reading) + 6, bytes(value), initial)

    def simulate(self, scenario: Scenario = "ride") -> Snapshot:
        self._state.simulate(_SCENARIOS.index(scenario) + 1)
        return self.snapshot
