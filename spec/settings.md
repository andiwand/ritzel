# Direct Di2 readings

**Source.** [Freehub’s gear report](https://github.com/BrickyStudios/freehub/blob/main/PROTOCOL.md#0x2ac1-periodic-information)
and [setup stream](https://github.com/BrickyStudios/freehub/blob/main/PROTOCOL.md#the-settings-stream-on-0x2afd)
describe these fields. The [decoder](../di2/src/settings.cpp) accepts a subset for 2×12.
The [bike check](#bike-check) covers the fields received on one RD-R7150.

| Field | Gear report `2AC1` byte | Setup `2AFD` tag | Accepted values |
|---|---|---|---|
| Active shift mode | 1 | `0B 00` | 0 Manual, 5 S1, 6 S2 |
| Chainrings | 13–14 | `0A B0` | 5 for 52/36, 6 for 50/34, 11 for 46/36 |
| Cassette | 15–16 | `0B B0` | 18 for 11–34, 20 for 11–36 |
| Front and rear positions | 3 and 5 | `0A 08`, `0B 08` | 1–2 and 1–12 |
| Front and rear limits | Counts at 4 and 6 | `0A 18`, `0B 18` | Min and max of 1–2 and 1–12 |
| Rear adjustment range | — | `0B 20` | Signed limits within ±18. Current offset unknown |
| Battery tags | — | `26 10`, `26 40` | Raw values 0–100, meaning unknown |

**Source.** Offsets start at zero. The gear and setup decoders treat pattern IDs as little-endian. The [gear report](telemetry.md#gear-notification)
has 17 bytes and type zero. Only valid 2×12 positions enable the three extra labels.
A new valid report replaces all three, even when some become unknown. The browser never opens setup.

**Source.** Setup notifications have ten bytes. After the leading zero and two tag bytes, read only the
parameters listed above. A required `FF` means missing. Unused bytes can contain unrelated data.
The [Mac check](../tools/README.md#run-one-check) listens during the existing opener and for one
second afterwards. It omits unrecognized or conflicting fields and starts fresh each session.

**Measured offline.** The pinned provider with simulated Bluetooth delivered a sample cassette value
using the existing setup and exit sequence. Chromium and WebKit compared synthetic settings with the
[real Cyclist backup](backup.md). At the time only gearing overlapped. A settings file cannot
create a backup, verify a button change or authorize a write.

## Cyclist command model

**Source.** Local inspection of Cyclist 5.4.8 on Android identified the following unit command
pairs. These are internal tags. Transport, destination, model support and reply framing must
be checked separately. No new request is sent by the settings reader.

| Field | Read | Write | Evidence in Cyclist |
|---|---|---|---|
| Chainrings and cassette | `0A B4`, `0B B4` | `0A B0`, `0B B0` | `getFcTeethPtn` and `getCsTeethPtn` combine two parameters as `first OR (second << 4)` |
| Shift mode | Unverified | `0A 00` or `0B 00` | `setShiftMode` selects the unit family and supplies one byte |
| Front and rear adjustment | `0A 14`, `0B 14` | Unverified | `MUUnitDataLink.getAdjustLevel` returns current and maximum as signed bytes. Both derailleur readers use the first byte |
| Multi-shift speed | `0B 54` | `0B 50` | `getLumpShiftPattern` supplies the first byte to `SynchroShiftIntervalType` |
| Multi-shift limits | `0B 64` | `0B 60` | `LumpShiftLimit` takes up then down. Its writer sends both together |
| Multi-shift switches | `0B 6C` | `0B 68` | `getLumpShiftSwOnOff` supplies a bit mask. Interpretation depends on the connected switches |
| Wireless mode | `40 54` | `40 50` | `EtubeDataLinksDccCommand.getWirelessMode` supplies one byte for `WirelessMode` |
| Synchro and secondary map | `32 AC`, `32 EC` | `32 A8`, `32 E8` | `MUUnitDataLink` has separate Synchro and SubSynchroMap operations. Their relationship to S1 and S2 is unverified |

**Source.** The [offline decoder](../di2/src/settings.cpp) takes a two-byte read tag followed
by the parameters Cyclist consumes. Gearing, offsets and limits take two bytes each. Speed,
switch mask and wireless mode take one. For explicit replies only, `FF` means −1 for an offset
with maximum 18 and no limit for one shift direction. The gearing decoder accepts two nibbles.
For example, `02 01` gives pattern 18. The mapping to tooth counts still needs a bike check.

**Source.** Cyclist's multi-shift writers use four parameters, with zeros after the speed,
up/down pair or switch mask. The wireless writer uses one byte. The [trial checker](../tools/README.md#review-a-settings-trial-offline)
accepts only these recorded write layouts. Gearing is separate. The chainring writer splits
the pattern into nibbles while the cassette writer supplies one byte followed by zero.

**Unknown.** A unit read tag, a write tag and a setup notification can have different meanings
even when they share bytes. No framing or destination for these operations has been verified
on this bike. Neither decoder can establish that a recorded setting persisted.

**Guess.** A setup notification with the same tag may carry the same parameters as a command
reply. The decoder accepts the following provisional readings for comparison only.

- Adjustment requires maximum 18 and an offset within ±18. A leading `FF` could mean −1 or a missing value, so omit it.
- Speeds 1–5 run from Very slow to Very fast. Omit Off, Super fast and unknown codes.
- Keep switch masks 0–15 as numbers. Do not equate them with the visible on/off switch.
- Show a limit pair only when both values are 2 or 3. Cyclist uses `FF` for no limit, also a possible missing value.
- Wireless values 0–3 correspond to Off, ANT, Bluetooth LE and both.

**Unknown.** Verify these interpretations against fresh Cyclist readings. A single visible limit
cannot back up two directions. See [multi-shift](backup.md#multi-shift). The web app cannot use
these provisional readings to authorize changes.

## Bike check

**Measured on 2027-01-01.** Two independent Mac sessions on the [RD-R7150](bike.md) sent the
exit sequence and disconnected. CoreBluetooth reported no remaining gear connection afterwards.
Both files reopened in Chromium and WebKit. Seven fields agreed.

| Reading | First setup | Second setup | Standard readings before second setup |
|---|---|---|---|
| Mode | Manual | Manual | Manual |
| Positions | Front 1, rear 7 | Front 1, rear 7 | Front 1, rear 7 |
| Position ranges | 1–2 and 1–12 | 1–2 and 1–12 | Counts 2 and 12 |
| Rear adjustment range | −18 to +18 | Missing | Unchecked |
| Battery tags `26 10` and `26 40` | 80 and 50 | 80 and 50 | Battery level `2A19` was 50% |

**Measured.** Neither file supplied chainrings or cassette. The second setup returned `FF FF`
for chainrings and no cassette tag. The gear report also gave no recognized patterns.
This leaves no common values to check against the 23 Cyclist fields. The backup remains unchanged.

**Unknown.** The reported 80 differs from the standard charge reading. One match at 50 cannot
establish what the other tag means. Compare both again at a different charge level. Earlier exports
used charge and capacity labels. The web reader shows their raw values without changing the files.
