# E-TUBE PROJECT Cyclist coverage

**Target.** Match the bike functions of Cyclist for the [105 Di2 2×12](bike.md).
The [Cyclist manual](https://si.shimano.com/en/um/7J4MA/ABOUT_THE_PROJECT) covers many systems.
A menu in the manual does not establish support on this bike. E-bike, power meter and suspension controls
require other hardware. Account and cloud features are outside Ritzel's local-only design.

**Measured.** The owner recorded five components, the Customize overview and two adjustment values in
E-TUBE. See [the observations](bike.md) and [Ritzel's first readings over Bleak](access.md).

## Feature checklist

**Sources.** The first column links to Shimano's documentation. The other columns describe Ritzel's
implementation and remaining checks. Confirm each option against this bike before treating it as supported.

| Cyclist function | Ritzel today | Still needed on the bike |
|---|---|---|
| [Components and firmware](https://bike.shimano.com/en-UK/products/apps/firmware-update.html) | Offline release comparison, [Cyclist readings](bike.md#local-comparison) and direct Mac checks for both ST-R7170 levers | Identify each component and its installed firmware directly over Bluetooth |
| [Battery and gears](access.md) | Session gear visits, system battery history and optional [shifter levels](telemetry.md#shifter-batteries) | Verify live rear shifts in the browser and check when shifter levels arrive |
| [Switch assignments](https://si.shimano.com/fi/um/7J4MA/switch) | Left X changed and restored [directly on Mac](backup.md#native-left-x-trial) and [through Cyclist](backup.md#pixel-change-and-restore). All four [pickers](backup.md#button-codes) checked. Ten choices, duplicate warnings, demo search and simulated Mac tap identification | Verify updated readback, other pairings, button search, remaining writes and duplicate restrictions |
| [Shift modes](https://si.shimano.com/sl/um/7J4MA/shift_mode) | [Cassette and position rules](settings.md#rear-unit-reads) in simulation. [Map rows](settings.md#shift-maps) decoded offline. Offline compensation and mode checks. Demo profile selection, naming, copying and reset | Confirm live fields, maps, ranges, file naming, deletion and mode selection |
| [Multi-shift](https://si.shimano.com/sl/um/7J4MA/shift_mode) | [Interval, both limits and switch mask](settings.md#rear-unit-reads) in simulation. Timed hold preview | [Check both directional limits](backup.md#multi-shift) and confirm supported intervals |
| [Wireless settings](https://si.shimano.com/pl/pdfs/um/7J4MA/UM-7J4MA-010-ENG.pdf#page=102) and [pairing](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=44) | Provisional mode reading. Demo transmission, bike name and shifter pairing states | Verify transmission settings and recovery. Keep pairing, unit names and passkeys in E-TUBE for now |
| [Maintenance](https://si.shimano.com/en/um/7J4MA/MAINTENANCE) | Offline rear adjustment checks, [gear use import](../tools/README.md#import-gear-use-on-macos) and manual fault records | Check gear usage, error history, battery safeguards and adjustment procedures |

**Source.** Shimano lists 37 adjustment positions (−18 to +18) for both the
[RD-R7150](https://si.shimano.com/en/pdfs/dm/RARD010/DM-RARD010-07-ENG.pdf#page=30) and
[FD-R7150](https://si.shimano.com/en/pdfs/dm/RAFD011/DM-RAFD011-02-ENG.pdf#page=14).
The [gear usage screen](https://si.shimano.com/pl/pdfs/um/7J4MA/UM-7J4MA-010-ENG.pdf#page=106)
shows rear gear use by chainring. The [connected bike](bike.md#shift-profiles-and-maintenance) showed this screen.

**Guess.** The web demo uses hypothetical shift points, ranges, timings, pairing state and battery health.
Its shift preview requires a ratio change in the requested direction and separate return points. It reserves
the smallest two sprockets on the small ring when position control is on. These are illustrative rules.
The 11–34 and 11–36 examples use [Shimano cassette counts, page 140](https://productinfo.shimano.com/pdfs/product/thisyear/2026-2027_Specifications_v030_en.pdf#page=140).
Cyclist showed [11–34 selected](bike.md#shift-profiles-and-maintenance). Other combinations remain untested.

## Shift intervals

**Source.** The [Cyclist manual, page 62](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=62)
describes the synchronized shift interval separately from the multi-shift interval. Cyclist 5.4.8
uses a shift limit field on the profile cards with Normal, Slow and Very Slow options.

**Measured.** The [profile previews](bike.md#local-comparison) contained parts of neighboring cards.
Only the label fully inside each pager was counted. Both central labels showed Normal.

## Offline firmware list

**Source.** [Shimano firmware releases](https://bike.shimano.com/en-UK/products/apps/firmware-update.html),
checked 2027-01-01. The [Di2 FAQ](https://bike.shimano.com/en-NZ/support-and-service/faq/DI20A.html)
identifies both ST-R7170 sides. Shimano lists the release under the common model.
The [Cyclist FAQ, N-7010](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html)
describes the wired connection needed to update wireless shifters. A newer listed release
may therefore coexist with a [wireless session showing no available updates](bike.md#local-comparison).

| Model | Component firmware | Release date |
|---|---|---|
| RD-R7150 | 4.4.0 | 2026-08-19 |
| ST-R7170-L and ST-R7170-R | 4.4.0 | 2026-08-19 |
| FD-R7150 | 4.2.0 | 2024-05-24 |
| BT-DN300 | 4.2.0 | 2024-05-24 |

Ritzel compares three numeric fields locally. A match means only that the installed version matches
this list. A newer release may exist. Unknown models, missing values and other formats stay unverified.
Never compare the separate Bluetooth LE version with component firmware or infer update eligibility.
Cyclist confirmed the installed RD version on the [bike](bike.md).

To refresh the list, check the exact models and release dates above, update
[`firmware.js`](../website/app/firmware.js), its tests and this table, then rebuild the design and site.
The app never polls Shimano, downloads firmware or installs updates. It can
[review local packages and verify reported versions](firmware.md) after an update in E-TUBE.
