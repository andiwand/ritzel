# Direct Di2 readings

**Source.** [Freehub’s gear report](https://github.com/BrickyStudios/freehub/blob/main/PROTOCOL.md#0x2ac1-periodic-information)
and [setup stream](https://github.com/BrickyStudios/freehub/blob/main/PROTOCOL.md#the-settings-stream-on-0x2afd)
describe these fields. The [decoder](../di2/src/settings.cpp) accepts a subset for 2×12.
All tags and offsets below are provisional on the reference bike.

| Field | Gear report `2AC1` byte | Setup `2AFD` tag | Accepted values |
|---|---|---|---|
| Active shift mode | 1 | `0B 00` | 0 Manual, 5 S1, 6 S2 |
| Chainrings | 13–14 | `0A B0` | 5 for 52/36, 6 for 50/34, 11 for 46/36 |
| Cassette | 15–16 | `0B B0` | 18 for 11–34, 20 for 11–36 |
| Front and rear positions | 3 and 5 | `0A 08`, `0B 08` | 1–2 and 1–12 |
| Front and rear limits | Counts at 4 and 6 | `0A 18`, `0B 18` | Min and max of 1–2 and 1–12 |
| Rear adjustment range | — | `0B 20` | Signed limits within ±18. Current offset unknown |
| Battery charge and capacity | — | `26 10`, `26 40` | 0–100% each |

**Source.** Offsets start at zero. Pattern IDs are little-endian. The [gear report](telemetry.md#gear-notification)
has 17 bytes and type zero. Only valid 2×12 positions enable the three extra labels.
A new valid report replaces all three, even when some become unknown. The browser never opens setup.

**Source.** Setup notifications have ten bytes. After the leading zero and two tag bytes, read only the
parameters listed above. A required `FF` means missing. Unused bytes can contain unrelated data.
The [Mac check](../tools/README.md#run-one-check) listens during the existing opener and for one
second afterwards. It omits unrecognized or conflicting fields and starts fresh each session.

**Measured offline.** The pinned provider with simulated Bluetooth delivered a sample cassette value
using the existing setup and exit sequence. Chromium and WebKit compared synthetic settings with the
[real Cyclist backup](backup.md). Only chainrings and cassette overlap. A settings file cannot
create a backup, verify a button change or authorize a write.

**Unknown.** Which fields the reference bike sends on each connection. Compare two independent reads
with Cyclist. A shift profile preview cannot confirm the active mode.
