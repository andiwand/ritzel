# E-TUBE PROJECT Cyclist coverage

**Target.** Match the non-update bike functions of Cyclist for the [105 Di2 2×12](bike.md).
The [Cyclist manual](https://si.shimano.com/en/um/7J4MA/ABOUT_THE_PROJECT) covers many systems.
A menu in the manual does not establish support on this bike. E-bike, power meter and suspension controls
require other hardware. Account and cloud features are outside Ritzel's local-only design.

**Measured.** The owner recorded five components, the Customize overview and two adjustment values in
E-TUBE. See [the observations](bike.md). No live Ritzel session has been measured on this bike.

## Feature checklist

**Sources.** The first column links to Shimano's documentation. The other columns describe Ritzel's
implementation and remaining checks. Confirm each option against this bike before treating it as supported.

| Cyclist function | Ritzel today | Still needed on the bike |
|---|---|---|
| [Components and firmware](https://bike.shimano.com/en-UK/products/apps/firmware-update.html) | Manual version check, automatic comparison of reported model and firmware, five demo components | Verify component discovery, firmware fields and separate Bluetooth LE version |
| [Battery and gears](access.md) | Read-only rear gear and system battery, example shifter status | Verify both chainrings, each shifter and battery reporting |
| [Switch assignments](https://si.shimano.com/fi/um/7J4MA/switch) | Four demo buttons, front toggle, front and rear shifts, RD function and D-FLY 1–4 | Check available functions, physical button search, duplicate restrictions and hardware response |
| [Shift modes](https://si.shimano.com/sl/um/7J4MA/shift_mode) | Tooth counts, six numbered profiles per combination, S1/S2, both shift points, compensation, interval and position control | Verify maps, ranges, file naming, deletion and mode selection |
| [Multi-shift](https://si.shimano.com/sl/um/7J4MA/shift_mode) | Demo on/off, five speeds, hold limits and timed preview | Verify intervals and supported limits |
| [Wireless settings](https://si.shimano.com/pl/pdfs/um/7J4MA/UM-7J4MA-010-ENG.pdf#page=102) and [pairing](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=44) | Demo transmission and shifter pairing states | Verify transmission settings and recovery. Keep pairing, unit names and passkeys in E-TUBE for now |
| [Maintenance](https://si.shimano.com/en/um/7J4MA/MAINTENANCE) | Demo front and rear adjustment and example status. Live packet warnings are local | Check error history, battery safeguards and adjustment procedures |

**Guess.** The web demo uses hypothetical shift points, ranges, timings, pairing state and battery health.
Its shift preview requires a ratio change in the requested direction and separate return points. It reserves
the smallest two sprockets on the small ring when position control is on. These are illustrative rules.
The 11–34 and 11–36 examples use [Shimano cassette counts, page 140](https://productinfo.shimano.com/pdfs/product/thisyear/2026-2027_Specifications_v030_en.pdf#page=140).
The owner's cassette and allowed combinations remain unconfirmed.

## Offline firmware list

**Source.** [Shimano firmware releases](https://bike.shimano.com/en-UK/products/apps/firmware-update.html),
checked 2026-12-31. The [Di2 FAQ](https://bike.shimano.com/en-NZ/support-and-service/faq/DI20A.html)
identifies both ST-R7170 sides. Shimano lists the release under the common model.

| Model | Component firmware | Release date |
|---|---|---|
| RD-R7150 | 4.4.0 | 2026-08-19 |
| ST-R7170-L and ST-R7170-R | 4.4.0 | 2026-08-19 |
| FD-R7150 | 4.2.0 | 2024-05-24 |
| BT-DN300 | 4.2.0 | 2024-05-24 |

Ritzel compares three numeric fields locally. A match means only that the installed version matches
this list. A newer release may exist. Unknown models, missing values and other formats stay unverified.
Never compare the separate Bluetooth LE version with component firmware or infer update eligibility.
The owner's final installed RD version is unknown.

To refresh the list, check the exact models and release dates above, update
[`firmware.js`](../website/app/firmware.js), its tests and this table, then rebuild the design and site.
The app never polls Shimano, downloads firmware or installs updates.
