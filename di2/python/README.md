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
All real-bike behavior is unverified.
