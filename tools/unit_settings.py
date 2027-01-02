"""One owner-authorized session with the eight fixed rear derailleur reads."""

import asyncio

from ritzel_di2 import parse_rear_response, rear_queries

from tools.switches import CheckError, LEVER_COMMAND, SetupCheck

RESPONSE = "00002af9-5348-494d-414e-4f5f424c4500"
# Check the installed binding independently before opening setup.
READS = tuple(bytes.fromhex("0013" + tail) for tail in (
    "0b5400", "0b6400", "0b6c00", "0bb400", "0b1400", "4054ff",
    "0b7c01020000", "0b7c02020000",
))


class RearSettingsCheck(SetupCheck):
    response = RESPONSE

    def __init__(self, provider):
        super().__init__(provider)
        self.client = None
        self.version_seen = False
        self.pending = None
        self.fields = {}
        self.missing = []
        self.queries = rear_queries()

    async def prepare(self, client):
        if self.client is not None or self.error or not client.is_connected:
            raise CheckError("Expected a fresh connection.")
        if self.provider.PCE_COMMAND != LEVER_COMMAND or self.provider.PCE_RESPONSE != RESPONSE:
            raise CheckError("Unexpected Shimano characteristics.")
        if tuple(request for _, request in self.queries) != READS:
            raise CheckError("Unexpected read requests. Rebuild the Python binding.")
        self.client = client
        self.listening = True

    def receive(self, _, data):
        if not self.listening or self.error:
            return
        if data[:3] == b"\x33\x01\x2e":
            if len(data) != 10 or data[3:6] != b"\x44\x00\x00":
                self.fail("Unexpected setup firmware. Stopping.")
            elif self.pending is None:
                self.version_seen = True
            return
        if len(data) < 3 or data[0] != 0x33:
            return

        def matches(request):
            return data[1] == request[2] and data[2] in (request[3] + 2, request[3] + 3)

        if not any(matches(q) for q in READS):
            return
        if not self.pending or len(data) != 10 or self.finished.is_set() or not matches(self.pending):
            self.fail("Unexpected or duplicate unit reply. No retry.")
            return
        if self.pending[3] == 0x7c and data[2] == 0x7e and data[3:5] != self.pending[4:6]:
            self.fail("Gear position reply for the wrong chainring. No retry.")
            return
        result = parse_rear_response(self.pending, bytes(data))
        if result is not None:
            self.fields[result[0]] = result[1]
        self.finished.set()

    async def collect(self):
        if self.error:
            raise self.error
        if not self.version_seen:
            raise CheckError("Missing setup version 4.4.0. No unit requests sent.")
        for name, request in self.queries:
            if self.error:
                raise self.error
            if not self.client.is_connected:
                raise CheckError("Lost connection before unit read.")
            self.pending = request
            self.finished.clear()
            try:
                async with asyncio.timeout(5):
                    await self.client.write_gatt_char(LEVER_COMMAND, request, response=True)
                    await self.finished.wait()
                if name not in self.fields:
                    self.missing.append(name)
            except TimeoutError:
                raise CheckError(f"Timed out reading {name}. No retry.") from None
        if self.error:
            raise self.error
        if not self.fields:
            raise CheckError("No recognized unit replies. No file saved.")
        return self.fields.copy()
