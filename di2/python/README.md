# ritzel-di2

Python 3.11 or newer. From a source checkout, install with `python -m pip install ./di2` in a virtual
environment with CMake and a C++23 toolchain. The installed simulator and decoder need no network,
Bluetooth permission or runtime dependencies.

```python
from ritzel_di2 import Session

session = Session()
demo = session.simulate("ride")
assert demo.simulated and demo.rear.number == 7
assert len(demo.demo_profile["components"]) == 5

session.connect()
session.ready()
assert session.receive("battery", bytes([85])).battery == 85
session.disconnect()
```

The current 2×12 gear report can include provisional `shift_mode`, `chainrings` and `cassette`
labels. Missing or unrecognized values are `None`. For a separate [setup notification](../../spec/settings.md),
`parse_setting(payload)` returns a name and value pair or `None`. Neither API opens setup.

For the offline [Cyclist model](../../spec/settings.md#cyclist-command-model), use
`parse_unit_reply(bytes)` for a read tag and its reply parameters, or `parse_unit_write(bytes)`
for a recorded write tag and parameters. Both return a name and value pair or `None`.
`parse_front_exchange(request, parameters)` takes a recorded front request body and its reply
parameters, without the transport header, and returns the same shape. Map rows must echo the requested selectors.
`rear_queries()` lists the experimental rear reads. `parse_rear_response(request, response)`
checks one complete request and notification. These helpers never connect to a bike.

Use `parse_switch_report(payload)` for a [Shimano 2AF9 event](../../spec/telemetry.md#wireless-switch-reports).
It returns the pairing slot and four optional samples, or `None` for an unrecognized packet.
Each sample keeps the function and state codes. The Bluetooth adapter never requests button mode.

For ST-R7170, create a fresh `PaddleReader()` per session. Feed each notification to
`reader.receive(payload)`. It returns `(slot, x_code, y_code)` after a matching press and release,
or `None` if no tap completed. Discard the readings on `ValueError`. A slot alone gives no side.

For a six-byte shifter battery report, `shifter_slots(payload)` returns the zero-based left and
right positions, or `None` if either side is missing or ambiguous. Use only within one connection.

## Optional Bluetooth

Install `python -m pip install './di2[ble]'` instead to add Bleak. Run in one asyncio loop.
A real scan needs Bluetooth permission. Only connect to your own stationary bike after disconnecting E-TUBE.
The platform handles any required pairing. Never log device names or identifiers.

```python
from ritzel_di2.ble import Bike, scan

async def read_battery(choose):
    choices = await scan()
    selected = choose(choices)  # Your local UI returns the owner's choice, or None
    if selected is None:
        return None
    async with Bike() as bike:
        current = await bike.connect(selected)
        return current.battery
```

For notifications, register `unsubscribe = bike.observe(callback)` and keep the context open.
The callback receives a snapshot immediately and on each change. Call `unsubscribe()` when done.
Cancel the connection task to interrupt discovery. Leaving the context disconnects the client.
If disconnection fails, call `await bike.disconnect()` again before connecting another bike.
Late notifications from the old session are ignored.
On an RD-R7150, Bleak on macOS received gear notifications and battery level. The reported firmware
matched the Bluetooth LE version in E-TUBE. The model was unavailable.

## Lever checks

`lever_request(slot)` returns the recorded ST-R7170 read request for pairing positions 0–3.
`read_lever(slot, events)` checks the request, press, firmware reply and release as a tuple
of four byte strings. It returns the live X and Y codes for firmware 4.3.0 or `None`.
Only the [separate Mac tool](../../tools/README.md#change-a-button-directly-on-macos) sends a setting change.
