# Reading battery and gears

**Source.** Kinora's `spec/shifting.md` (revision `78baf50`) and `Di2` in its `Shifting.kt`.
Kinora cites [observations from a single-chainring RD-M8250](https://github.com/vanderkley/garmin-edge-di2/blob/main/docs/PROTOCOL.md).
**No measurements yet** on [our RD-R7150](bike.md). The tests use synthetic values.

Pass the characteristic value alone to the [decoders](../di2/include/di2/telemetry.hpp).
Offsets start at zero. The [Bluetooth adapters](access.md) handle device connections outside C++.

## Battery

**Source.** Kinora uses the standard Battery Service `180F` and Battery Level characteristic `2A19`.
The [Bluetooth SIG description, page 13](https://www.bluetooth.com/wp-content/uploads/2019/03/PHD_Transcoding_WP_v16.pdf#page=13)
specifies one unsigned byte from 0 to 100 percent. A missing reading is distinct from 0%.

## Gear notification

**Source.** Kinora listens on Shimano service `000018ef-5348-494d-414e-4f5f424c4500`,
characteristic `00002ac1-5348-494d-414e-4f5f424c4500`. Only the 17-byte layout is recognized.
The [source observations](https://github.com/vanderkley/garmin-edge-di2/blob/main/docs/PROTOCOL.md)
also report 3- and 6-byte packets. The session ignores those without changing the last reading or error.

| Byte | Meaning | Evidence |
|---|---|---|
| 3 | Possible front position | Guess |
| 4 | Possible front count | Guess |
| 5 | Rear position, 1 for the largest cog | Source – Kinora |
| 6 | Rear count | Source – Kinora |

**Source.** Kinora checks that positions start at 1 and fit the count, with at most 14 rear cogs and
3 chainrings. These are plausibility checks. An impossible rear value invalidates the reading.
Unknown front values such as `FF FF` leave the rear intact.

**Guess.** Even plausible front values are exposed as `unverified_front`. Compare both chainrings on the
stationary bike before assigning small or large to either number. No other bytes are interpreted.

## Optional component information

**Source.** The Bluetooth SIG [assigned numbers](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Assigned_Numbers/out/en/index-en.html)
define the Device Information service `180A`, Model Number String `2A24` and Firmware Revision String `2A26`.
**Guess.** The RD-R7150 may expose these standard characteristics. No observation on this bike yet.
The [session API](../di2/include/di2/session.h) accepts 1–64 printable ASCII bytes as a conservative local
limit. Missing values stay unknown. Neither value establishes a component inventory or permits changes.

## Simulator

**Source.** The simulator in `di2/src/session.cpp` uses the five [recorded components](bike.md),
the pre-update RD version 4.3.1, the Customize overview and the two Maintenance offsets.
These observations were made at different times. They are combined only for the demo.

**Guess.** Battery percentages, gear readings, failures and the entire `examples` section (button assignments,
mode, speed and shift limit) are synthetic. No live session has a demo profile.
