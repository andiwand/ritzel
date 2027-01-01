# Reading battery, gears and switches

**Source.** Kinora's `spec/shifting.md` (revision `38e9c4c`) and `Di2` in its `Shifting.kt`.
Kinora cites [observations from a single-chainring RD-M8250](https://github.com/vanderkley/garmin-edge-di2/blob/main/docs/PROTOCOL.md).
**Measured.** See the [first RD-R7150 readings](access.md). The tests use synthetic values.

Pass the characteristic value alone to the [decoders](../di2/include/di2/telemetry.hpp).
Offsets start at zero. The [Bluetooth adapters](access.md) handle device connections outside C++.

## Battery

**Source.** Kinora uses the standard Battery Service `180F` and Battery Level characteristic `2A19`.
The [Bluetooth SIG description, page 13](https://www.bluetooth.com/wp-content/uploads/2019/03/PHD_Transcoding_WP_v16.pdf#page=13)
specifies one unsigned byte from 0 to 100 percent. A missing reading is distinct from 0%.

## Gear notification

**Source.** Kinora listens on Shimano service `000018ef-5348-494d-414e-4f5f424c4500`,
characteristic `00002ac1-5348-494d-414e-4f5f424c4500`.
The [source observations](https://github.com/vanderkley/garmin-edge-di2/blob/main/docs/PROTOCOL.md)
also report 3- and 6-byte packets. These leave the last gear and any warning intact.

**Source.** The 17-byte gear report has type zero at byte 0. See [direct readings](settings.md)
for the provisional mode, chainring and cassette fields.

**Measured on 2027-01-01.** In a 40-second Bleak check, `2AC1` sent 158 reports of 17 bytes,
three of 3 bytes and one of 15 bytes. No change in gear was observed. The 15-byte packet triggered
a length warning. The next valid report cleared it. Its purpose is unknown. No raw packets were saved.

| Byte | Meaning | Evidence |
|---|---|---|
| 3 | Front position, 1 for small and 2 for large | Measured on one RD-R7150 |
| 4 | Front count | Measured on one 2×12 |
| 5 | Rear position, 1 for the largest cog | Source – Kinora |
| 6 | Rear count | Source – Kinora |

**Source.** Kinora checks that positions start at 1 and fit the count, with at most 14 rear cogs and
3 chainrings. These are plausibility checks. An impossible rear value invalidates the reading.
Unknown front values such as `FF FF` leave the rear intact.

**Measured on 2027-01-01.** In a later shift test, the front reading changed 1 → 2 → 1 with the rear
at 4. The rear then changed 4 → 3 → 2 → 3 → 4 with the front at 1. Counts stayed at 2 and 12.
The session received 340 gear reports, three 3-byte notifications and two unknown 15-byte notifications.
The [browser adapter test](../di2/wasm/link.test.mjs) replays the sequence using synthetic packets.

**Measured.** The [physical check in Kinora](bike.md#kinora) confirmed 1 → 2 → 1 for small → large → small.
The value reports derailleur position. It cannot confirm that the chain has moved.
The API keeps the name `unverified_front` for compatibility. Other drivetrains are untested.

## Shifter batteries

**Source.** Kinora's `spec/shifting.md` at `38e9c4c` reports a six-byte `2AC1` notification
starting with `06` on an RD-R7150. Bytes 1–4 describe slots. `11` identifies the left road
lever and `12` the right (hex). Each slot uses two bits in byte 5, first slot lowest.
Values 0–3 mean unknown, low, medium and high. Kinora observed only high on this bike.

**Measured on 2027-01-01.** The timed gear test missed this report. A later Mac session received
it during five seconds of listening before button mode. Slot 0 was right and slot 1 left.
In the same connection, switch slot 0 reported codes 5/4 and slot 1 reported 2/3.
Both matched [Cyclist](bike.md#settings-seen-on-the-bike). That check retained no battery levels.

**Measured.** Both levels were high on the first [Chrome connection](access.md#browser-test)
and absent on reconnect. Kinora initially showed neither level. After the owner used Cyclist
Maintenance and disconnected, Kinora showed both as good. The next Chrome connection received
neither level. A later Chrome session after loading both levers in Cyclist received both levels
before the first gear reading. Whether refreshing in Cyclist causes the report remains unknown.

**Guess.** Battery positions and wireless switch slots correspond on other pairings too.
The Mac check uses a complete, unique layout from the same connection only. Conflicting layouts
or taps outside the detected pair stop the check. Without a layout it requests left then right.

**Source.** Web Bluetooth and Bleak use `di2_apply_initial` for discovery reads. A gear notification
supersedes a late gear read, but leaves room for a shifter battery report and vice versa.
The [test bike](access.md) offered notifications only on this characteristic. Tests with a
readable characteristic use simulated peripherals.

## Wireless switch reports

**Source.** Swift Click's [decoder](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/swift_click/ble/etube.py#L247-L274)
and [examples](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/tests/test_etube.py#L116-L166)
describe ten-byte reports on Shimano `2AF9`. The [standalone Mac check](../tools/README.md)
uses the C++ decoder through Python. The regular Bluetooth adapters never subscribe to this characteristic.

| Bytes | Interpretation |
|---|---|
| 0–2 | Report prefix `33 41 18` (hex) |
| 3 | Pairing slot. Do not infer left or right from it |
| 4–7 | Four switch samples. `FF` means absent. Otherwise the low five bits hold the function code and the high three hold the state |
| 8–9 | The decoder leaves these bytes uninterpreted |

**Source.** Cyclist 5.4.8's `DcasWSwitchUnit.updateWirelessSettingValues` reads bit 0 of
internal byte 7 into the battery level. With the leading `33` this would be byte 8.
**Unknown.** How that bit relates to the [two-bit levels](#shifter-batteries) on this bike.

**Source.** In the examples, a press (`05`), release (`25`), hold (`45`) and idle (`E5`)
all carry function code 5. The decoder preserves unknown codes. A present switch can have code zero.
The [tap reader](../di2/src/telemetry.cpp) discards a pending press if a malformed switch report
interrupts it. Other notification types can arrive between press and release.

**Measured on 2027-01-01.** The RD-R7150 sent two distinct paddle presses per ST-R7170 lever.
The first two function codes stayed constant on each lever. We used the instructed left-then-right
sequence for side and the [Cyclist Switch screen](bike.md#settings-seen-on-the-bike) for the labels.
The order of presses within each lever does not determine X and Y.

| Lever | Byte 4 and Cyclist X | Byte 5 and Cyclist Y |
|---|---|---|
| Left | 2 · Front shift up | 3 · Front shift down |
| Right | 5 · Rear shift down | 4 · Rear shift up |

**Measured on 2027-01-01.** A second session received seven reports per lever. Each lever sent
press, hold, hold, release for one paddle and press, hold, release for the other. The active
state was 0, 2 or 1 respectively. The other paddle stayed idle (7). Both function codes were
present in every report. The [Python replay](../di2/python/tests/test_session.py) uses these
X/Y samples with synthetic slots and unrelated fields.

**Measured.** The Mac tap check saw no `41 22` event during the first 1.5 seconds after
a right press. A later [Cyclist recording](backup.md#offline-switch-check) showed `33 41 22`
after a press for both reads and writes. The two unused switch samples were `E0 E0`
(idle, code 0). The write’s press and release reported different X assignments, so the
ordinary tap reader would reject that pair.

**Source.** Cyclist 5.4.8 for Android has separate wired and wireless values in its
`SwitchCondition` model. The wireless values for the [left X picker](backup.md#wireless-buttons)
also include 9 for RD function, 15 for Front Shift Next and 20–23 for D-FLY 1–4.
The [Mac check](../tools/check_login.py) compares only the ten picker functions and leaves
other codes unknown. Do not infer the side from a function code or use an event as a settings backup.

**Measured on 2027-01-01.** In a [remap test](access.md#live-buttons) left X changed from
2 to 15. The other three codes stayed at 3, 5 and 4. Cyclist confirmed Front Shift Next.
RD function and D-FLY remain untested on this bike.

## Optional component information

**Source.** The Bluetooth SIG [assigned numbers](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Assigned_Numbers/out/en/index-en.html)
define the Device Information service `180A`, Model Number String `2A24` and Firmware Revision String `2A26`.
**Measured.** The RD-R7150 reported `4.1.0.0` via `2A26` and no `2A24` in all three Bleak connections.
This matches the Bluetooth LE version in Cyclist. Leave the component firmware unverified.

**Source.** In Cyclist 5.4.8 for Android, the unit version reader splits the first parameter
into major and minor nibbles and reads the next two parameters separately.

**Measured.** During setup a ten-byte `2AF9` report [began with](access.md#stored-assignments) `33 01 2E 44 00 00`.
**Source.** Freehub's [request format](protocol.md#read-settings) gives `01 2E` as the reply to the
firmware request `01 2C`. Parameters then start at offset 3 and read 4.4.0.
The `44 00` pair occurred elsewhere too. Confirm the target component and a second version
before interpreting this as derailleur firmware.

**Source.** The [session API](../di2/include/di2/session.h) accepts 1–64 printable ASCII bytes as a conservative local
limit. Missing values stay unknown. Neither value establishes a component inventory or permits changes.

## Simulator

**Source.** The simulator in `di2/src/session.cpp` uses the five [recorded components](bike.md),
the pre-update RD version 4.3.1, the Customize overview and the two Maintenance offsets.
These observations were made at different times. They are combined only for the demo.

**Source.** The demo uses the four assignments observed in Cyclist, including right X for rear
down and right Y for rear up. The diagram does not identify a physical paddle by texture.

**Guess.** Battery percentages, gear readings, failures, active mode, speed and shift limit
are examples. No live session has a demo profile.
