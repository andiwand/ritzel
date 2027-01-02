# Protocol reference

How an app talks to the [RD-R7150](bike.md): characteristics, messages, reading and writing. The
[interactive guide](../website/protocol.html) shows the same material step by step. Byte layouts of
the live readings are in [telemetry.md](telemetry.md). All numbers are hex unless noted.

**Source.** Facts marked *Freehub* come from its [protocol notes](https://github.com/BrickyStudios/freehub/blob/main/PROTOCOL.md),
which describe two RD-R7150 with Bluetooth firmware 4.1.0.0. Facts marked *Swift Click* come from its
[client](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/swift_click/ble/etube.py).
Ritzel has not checked them unless a line says **Measured**.

## Are settings just memory?

**Source – Freehub.** No memory access is known. Each setting has a **group** and a **command**, such
as group `0B` for the rear derailleur and `00` for the shift mode. The bike answers in a format of its
own, may leave a setting out and may refuse a write. We found no command that reads a raw address range.

Three things are therefore uncertain:

| Question | State |
|---|---|
| Can we read everything? | One command starts a read-out of many settings. Others need their own request, and some may have none. Read-outs can be incomplete. |
| Do we understand the answers? | Ten tags in the read-out are not decoded. |
| Which packets write? | Mostly unknown. A read layout does not give the write layout. We [recorded](backup.md#offline-switch-check) left X in both directions. |

Saving undecoded values helps to spot unintended changes. It does not make them restorable.

## Characteristics

Shimano UUIDs are `0000xxxx-5348-494d-414e-4f5f424c4500`. The rest are standard Bluetooth UUIDs.

| Service | Characteristic | Direction | Use | Evidence |
|---|---|---|---|---|
| `18EF` | `2AC1` | Notify | Gears and shifter batteries | Measured |
| `18EF` | `2AC2` | Indicate | D-FLY channel events | Source – Swift Click |
| `180F` | `2A19` | Read, notify | Battery percentage | Measured |
| `180A` | `2A26` | Read | Bluetooth LE firmware | Measured |
| `18FF` | `2AF4` | Read | Login challenge, 16 bytes | Measured |
| `18FF` | `2AF3` | Write, indicate | Login proofs and replies | Measured |
| `18FF` | `2AFF` | Write | `FF 00` enters command mode | Measured as part of the button session |
| `18FF` | `2AFA` | Write | Commands | Measured as part of the button session |
| `18FF` | `2AF9` | Notify | Replies to commands, paddle reports | Measured |
| `18FF` | `2AFD` | Notify | Settings read-out | [Measured](settings.md#bike-check) |
| `18FF` | `2AFE` | Write | Further requests in the session opener. Meaning unknown | Source – Swift Click |
| `18FF` | `2AF5` | Write | `01` then `00` in the session opener. Meaning unknown | Source – both |
| `18FF` | `2AF8` | Unknown | Holds the passkey. Ritzel never touches it | Source – Freehub |
| `18FF` | `2AFB`, `2AFC` | Unknown | Named boot response and command. Ritzel never sends to `2AFC` | Source – Freehub |

## Three levels of access

| Level | Needs | Shifting | Used by |
|---|---|---|---|
| Live readings | Your choice of bike | Continues | Web app, Python adapter |
| Login | Six-digit passkey | May pause | [Mac check](../tools/README.md) |
| Setup session | Login, then command mode | **Stops** | Mac paddle and settings checks, native button tool, Cyclist |

**Measured.** Shifting returned after the completed paddle checks. Recovery after link loss is untested.
**Source – Swift Click.** A shortened opener left a bike unable to shift until E-TUBE connected again.
Do not trim the opener or send parts of it.

## Actions

### Watch gears and battery

1. Connect and find `2AC1`. Without it the device is unsupported.
2. Subscribe to `2AC1`, then to `2A19`. Read what is readable.
3. Decode each notification. Keep the last good value after a bad one.

### Log in

1. Read 16 bytes from `2AF4`. The challenge changes for each session.
2. Write `01` and the challenge encrypted with a key that includes the passkey. Expect `10 01 01`.
3. Write `02` and the challenge encrypted with the app's key. Expect `10 02 01`.

`10 01 02` means a wrong passkey. **Source – Swift Click.** The write itself may report an error although a
verdict still arrives. The Mac check therefore waits for the verdict and never resends.

### Open and close a setup session

**Source – Swift Click.** Write `FF 00` to `2AFF`, subscribe to `2AF9`, `2AFB` and `2AFD`, then send the
commands E-TUBE sends, in order. `00 0C 01` turns on paddle reports and `00 03 00` sets the protocol mode.
To leave, send `00 06 00` and disconnect.

### Identify a paddle

With a session open, a tap makes the lever report its functions on `2AF9`. See the
[layout](telemetry.md#wireless-switch-reports). We found no way to ask for them [without a press](access.md#stored-assignments).

### Read settings

**Source – Freehub.** There are two ways, both inside a setup session.

**Read-out.** `00 03 00` on `2AFA` starts a stream on `2AFD` with one ten-byte message per setting:
`00 <group> <command> <values…>`. Unused bytes at the end can hold leftovers from earlier messages.
`FF` means not stored. The stream can skip settings, so a missing tag means “not read”.

**Single request.** Write `00 13 <group> <command> <parameters…>` to `2AFA`. The reply on `2AF9` is
`33 <group> <reply> <data…>`. The reply number is the command plus 2 with data, or plus 3 without.

**Source.** Cyclist uses [this route](backup.md#offline-switch-check) for raw unit commands
when the destination matches the application slot. The prefix contains no numeric slot.
The lever’s pairing position is a separate field in the switch command.

**Measured.** During setup `2AF9` sent a report starting `33 01 2E 44 00 00`. This fits a reply to the firmware
request `01 2C` in the opener and version 4.4.0. We did not match it to the request.

**Source.** The [Mac settings check](settings.md) decodes recognized `2AFD` fields during the
existing opener. The separate [rear reader](settings.md#rear-unit-reads) requests eight
values on the application slot. Only simulations have exercised these requests.

| Tag | Setting | How | Notes |
|---|---|---|---|
| `0B 00` | Shift mode | Read-out | 0 manual, 5 S1, 6 S2. Measured manual |
| `0A 08` `0B 08` | Front and rear position | Read-out | Measured |
| `0A 18` `0B 18` | Front and rear position range | Read-out | Minimum and maximum. Measured |
| `0B 20` | Rear adjustment range | Read-out | Signed limits, without the current offset. Measured in one of two sessions |
| `0A B0` | Chainrings | Read-out | Pattern number from Freehub. Ours sent `FF FF` |
| `0B B0` | Cassette | Read-out | Pattern number from Freehub. Ours sent none |
| `26 10` | Battery tag | Read-out | Measured 80 decimal while the standard level was 50% |
| `26 40` | Battery tag | Read-out | Measured 50 decimal, meaning unknown |
| `01 2C` | Firmware | Request | Reply `01 2E` |
| `32 AC` `32 EC` | Synchro and secondary map | Request | [Mode, direction and positions](settings.md#shift-maps) |
| `0A B4` `0B B4` | Chainrings and cassette | Request | Cyclist uses separate front and rear destinations |
| `0B 7C` | Gear-position rules | Request | One row per chainring. Read-out interpretation unverified |
| `0A 9C` | Front shift interval | Request | [Shift limit](settings.md#shift-maps) |
| `33 04` | Gear usage | Request | Cyclist requests a history sequence. Only an empty reply seen |
| `32 CC` | Error log | Request | Cyclist requests a failure history entry. Only an empty reply seen |
| `41 18` | Button functions | Press | Measured on this bike |
| `0A 14` `0B 14` | Adjustment | Request | Current and maximum in Cyclist. Setup interpretation provisional |
| `0B 54` `0B 64` `0B 6C` | Multi-shift | Request | Speed, two limits and switch mask. [Cyclist model](settings.md#cyclist-command-model) |
| `40 54` | Wireless mode | Request | One byte in Cyclist. Setup interpretation provisional |
| `0B 0C` `0B 44` `0A 10` `01 B0` `02 00` `40 48` | Unknown | Read-out | Not decoded |

### Write a setting

**Measured.** The [native Mac trial](backup.md#native-left-x-trial) changed and restored left X on one pairing.
The web app remains read-only on a real bike.

- **Buttons. Measured.** Cyclist used `00 13 41 20` for both reads and writes. The operation
  after the pairing position and `01` was `03` for a read and `11` for a write. Changing X sent all
  four fields together. See [both exchanges](backup.md#offline-switch-check).
- **Replies. Measured.** The `33 41 18` press showed the old assignment. A `33 41 22` reply
  echoed the packed settings. The `33 41 18` release showed the new assignment.
  In a read, the `33 41 22` reply carried firmware bytes instead.
- **Shift mode.** **Source – Freehub.** One attempt, `00 13 0B F8 00 00`, was answered with `33 0B FB` and changed nothing.

**Measured.** The [Pixel trial](backup.md#pixel-change-and-restore) verified left X on a new connection after each change. Cyclist sent both operations.

A reply cannot prove that a value was saved. Reconnect and read again. The full sequence and its
preconditions are in the [plan](../PLAN.md#3-buttons).

## Next measurement

**Measured.** [Two Mac sessions](settings.md#bike-check) agreed on seven readings. Neither supplied
gearing to compare with the Cyclist backup. Compare the eight rear queries with Cyclist
on two independent connections. Repeat the battery comparison at a different charge level.
