# Cyclist backups and readback

**Measured on 2027-01-01.** Two [separate connections](bike.md#local-comparison) to the same
RD-R7150 gave matching readings on the Pixel. The first record came from replaying filtered
screens. The second came from the visible screens on a new connection. Both used Cyclist 5.4.8.
These are independent sessions with the same client. The [Mac check](#native-left-x-trial) reads live paddle functions.
The full set of 23 fields still requires Cyclist.

**Source.** The [file reader](../website/app/observations.js) accepts 23 Cyclist fields. They cover five
model and firmware pairs, chainrings and cassette, six S1/S2 preview values, three multi-shift
fields, two adjustments, four button assignments and wireless mode. The [backup](../website/app/backup.js)
requires two matching Cyclist captures. S2 points must use the selected rings and sprockets.
Ritzel checks that each S2 transition changes the gear ratio in the indicated direction.
The reader rejects notes and duplicate timestamps for backups. New same-day backups require both times. Older files may have only a date. Different timestamps
alone cannot prove independence or bike identity. Device identifiers and passkeys are excluded.

**Source.** The [direct settings file](settings.md) carries a separate set of up to 16 readings.
Gearing, multi-shift interval, adjustments and wireless mode can be compared with the Cyclist backup.
Separate [rear unit readings](settings.md#rear-unit-reads) cover eight fields. Four overlap with
Cyclist. The web app compares the two limit directions separately and checks the up limit against
the displayed value when the multi-shift group agrees across two sessions.

**Measured.** Chromium and WebKit exported and reopened the same two records. Changing left X
or the hold limit on an in-memory copy and undoing it left the file unchanged. Tests checked
unchanged, unexpected, missing and additional changes. No command was sent to the bike.

**Source.** Open a backup and two later Cyclist readings to compare all 23 fields at each step.
The reader orders the files by UTC capture time. With two setup readings instead, it checks
repeatability separately from the six fields Cyclist can also show. Setup readings can predate the backup.

**Guess.** Rehearsals use [demo rules](cyclist.md#feature-checklist) for S1 compensation and
S2 shift points. Changing gearing keeps rear positions fixed and recalculates both S2 previews.
The bike may reset other settings or reject a combination.

**Measured offline.** Chromium and WebKit replayed the saved native trial. Only left X differed
in the intermediate reading. All 23 visible fields matched after restoration. The two
[setup files](settings.md#bike-check) agreed on seven readings. Neither supplied any of the six shared fields.

## Cyclist presets

**Measured on 2027-01-01.** The Pixel had a single binary `latest.dat` in the bike's MyBike
presets folder. Its modification time was within seconds of the final read of the restored
assignments. The private copy matched the phone's SHA-256 checksum before and after transfer.
The contents and restoration procedure remain unverified. Keep the file private and use
independently verified readings for [step 2b](../PLAN.md#2b-back-up-the-affected-settings).

**Source.** In the Pixel's Android build of Cyclist 5.4.8, `BikeSettingPresenter.makePresetSection`
defines save and write actions. The menu builder `makeListSections` adds only the bike section.
We found no call to the preset section builder. The save dialog uses the latest Mybike preset.
The write path filters out disabled settings. Neither establishes a complete restore on this bike.

**Source.** Shimano documents [shift profile files](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=62)
in Cyclist. The [preset file workflow](https://si.shimano.com/en/pdfs/um/7J4WA/UM-7J4WA-016-ENG.pdf#page=33)
in E-TUBE PROJECT Professional belongs to a separate app.

## Multi-shift

**Source.** [Shimano's manual](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=70)
describes the interval and gear limit. Inspection of Cyclist 5.4.8 on Android found that
`MultiShiftSettingPresenter` handles enablement, interval and limit together. Its load path
takes the up value from a limit object with separate up and down fields. The rear derailleur
preset reader uses both fields. The apply path can write the pattern, switch state and a pair
of limit values. Supported branches depend on the connected hardware.

**Unknown.** The one visible limit cannot establish both stored values or what an interrupted
apply would leave on this bike. A later screen comparison covers only the visible fields.

**Source.** The screen reader records only the off state if the multi-shift switch is unchecked
and the interval label is visible. The offline copy keeps both the interval and the limit.
Missing fields in a real readback make the check incomplete.

## Wireless mode

**Source.** Cyclist 5.4.8 defines ANT, Bluetooth LE, both and off in `WirelessMode`.
**Measured.** Only the combined mode was seen on this bike. The other labels and disabled
multi-shift were tested with synthetic screens. Available choices and recovery remain unknown.

## Wireless buttons

**Source.** The [Mac tool](../tools/README.md#run-one-check) with `--save-switches` exports four live functions after
automatic side detection and a confirmed disconnect. The web app compares four live fields
and checks the 23 Cyclist fields separately. Live reports never count as a backup or saved readback.

**Source.** Cyclist 5.4.8 separates loading switch settings, writing them and receiving a wireless
write response. [Shimano’s Switch guide](https://si.shimano.com/fi/um/7J4MA/switch) calls for
holding the wireless switch during application. [FAQ NM-5030](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html)
explains why a configuration session must end before checking normal shifting.
The [Cyclist FAQ](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html) describes Front
Shift Next. A [direct read](access.md#live-buttons) confirmed its live code on the left lever.

**Measured on 2027-01-01.** The ST-R7170-L Switch X picker offered front and rear shifts in both
directions, D-FLY Ch. 1–4, RD function and FRONT SHIFT NEXT. “Assign opposite function to Y”
was disabled for Front Shift Next and available for Front shift up. It stayed unchecked.
Only the picker labels were checked for D-FLY and RD function.

**Measured on 2027-01-01.** With both levers loaded on a new Pixel connection, each picker
offered the same ten functions. We cancelled each picker. Apply stayed disabled, all four
functions matched their starting values and Cyclist disconnected. This check made no writes.

### Button codes

**Source.** Cyclist 5.4.8 uses separate stored and wireless values in `SwitchCondition`.
Values below are decimal. The last column indicates live event codes seen on this bike.

| Tool name | Setting | Live | Measured live |
|---|---|---|---|
| Front up | 0 | 2 | Yes |
| Front down | 1 | 3 | Yes |
| Rear up | 2 | 4 | Yes |
| Rear down | 3 | 5 | Yes |
| RD function | 16 | 9 | No |
| Front next | 18 | 15 | Yes |
| D-FLY 1–4 | 10–13 | 20–23 | No |

**Source.** Both ST-R7170 models inherit from `DcasWSwitchUnit`. We found calls to
`isDuplicatedInvalidType` on other switch families. **Unknown.** Which duplicate assignments
Cyclist will accept on the ST-R7170. An available picker entry alone cannot establish that.

### Cyclist trials

**Measured in Cyclist 5.4.8.** Both levers initially matched the backup. Changing left X from
Front shift up to Front Shift Next prompted a hold on the left lever. After disconnecting and
reconnecting, Cyclist requested both levers and showed Front Shift Next on left X with Apply
disabled. The other three assignments matched. Only the four assignments were read at this point.

**Measured.** Restoring Front shift up prompted a second left lever hold. The first reconnect
failed. After the owner woke the bike, Cyclist reconnected and requested both levers again.
Ritzel compared all 23 fields from this session with the backup. All matched. Cyclist returned
to the bike list after disconnecting. No write was retried.

**Measured.** In a second trial Chromium and WebKit compared the direct Mac export with a fresh
Cyclist reading while left X was remapped. All four functions matched. Only left X differed from
the backup. After restoration in Cyclist, a new connection confirmed all 23 original fields.
Ritzel saved and reopened the two matching Cyclist readings from before and after the trial.

**Source.** The [button check](../website/app/backup.js) compares a timestamped backup with a
later Cyclist reading. It shows the original picker choice when the firmware matches the tested versions
and exactly one assignment changed.
All 23 fields must be present. If supplied, the intervening live reading must agree with all
four assignments on recheck. The files cannot confirm bike identity, setup exit or normal shifting.

**Source.** In Cyclist 5.4.8 both ST-R7170 models define X as A and Y as B. The shared wireless
setter packs four conditions together (A, B, C and S). For each missing entry,
`STSWUnit.setLoadedValueIfEmpty` takes the matching button's loaded value, or `NONE` if no
button matches. C and S have no corresponding button in these two models. The fallback uses
the app's ordinary value for `NONE`. Do not substitute a wireless event code for it.

**Source.** `CustomizeSwitchPresenter.onReceiveWriteResponse` checks the pairing field and
updates the unit in memory. Reconnect and read again to verify persistence. The presenter can
also configure two-stage presses on models that enable X2 and Y2 by default. We found no such
enablement for either ST-R7170 lever.

## Offline switch check

**Source.** In Cyclist 5.4.8, `SwitchUnitReadWriter.setUnits` prefers the wireless rear
derailleur and falls back to the wireless unit. The writer passes that unit's slot as the
destination. `DcasWUnitDataLink.setWirelessSwitchCondition` puts the lever's pairing position
in byte 2 of the internal `41 20` command (counting from zero). These are independent inputs.

**Source.** In Cyclist 5.4.8, `DataLinksPce.checkProtocolMode` takes the application slot from
the low five bits of the first reply parameter. For a raw unit command, `BlePort.write`
compares the destination with that slot. On a match, it replaces the internal command and
destination with `00 13` on PCE_COMMAND. A different destination uses FREE_COMMAND.
The prefix therefore indicates the route but does not encode the numeric slot.

**Source.** The command packs four conditions in A, B, C, S order.
Two bytes contain pairs of low nibbles. A third holds two high bits per
condition. The settings model uses 0 for Front up, 1 for Front down, 18 for Front Shift Next
and 15 for NONE. The corresponding [live codes](telemetry.md#wireless-switch-reports) for the
first three are 2, 3 and 15.

**Source.** `DcasWInformationReceiver` correlates a cached `41 18` report with a `41 22`
reply for the same pairing position. The comparison with 3 in internal byte 4 supplies
a flag for reads. The write callback gets the pairing position and cached parameters.

**Measured on 2027-01-01.** The Pixel’s Bluetooth log captured the following characteristic
values in Cyclist 5.4.8 on one RD-R7150 with ST-R7170 levers. The left lever was in position
1 in this session. The table shows both changes in order, from top to bottom in each column.

| Event | Front shift up → Front Shift Next | Restore Front shift up |
|---|---|---|
| Request | `00 13 41 20 01 01 11 21 FF 40 00` | `00 13 41 20 01 01 11 01 FF 00 00` |
| Y pressed, old X | `33 41 18 01 E2 03 E0 E0 01 FF` | `33 41 18 01 EF 03 E0 E0 01 FF` |
| Settings echo | `33 41 22 01 03 11 21 FF 40 FF` | `33 41 22 01 03 11 01 FF 00 FF` |
| Y released, new X | `33 41 18 01 EF 23 E0 E0 01 FF` | `33 41 18 01 E2 23 E0 E0 01 FF` |

**Measured.** The press came 19.95 s and 7.41 s after the requests. The echoes followed
the presses by 34 and 35 ms. The release reports arrived about a second after each press.
These intervals include the rider’s response. They do not establish timeouts.
The filter found no other unfragmented ATT Write Request or Write Command with at least
three value bytes on that connection within two seconds of either request. Shorter writes,
fragments and commands outside those windows were not checked.
Both requests preserved Y and encoded C and S as NONE. Both unused live samples were `E0`.

**Measured.** A left lever read used `00 13 41 20 01 01 03 00 00 00`. Its reply was
`33 41 22 01 03 03 43 00 00 FF`. The `03` operation returned version 4.3.0.
The `11` operation echoed the settings instead. A `41 22` prefix alone cannot distinguish them.

**Measured.** The [offline checker](../di2/src/switch_trial.cpp) matched one read at
position 1 (X/Y codes 2/3) and two at position 0 (5/4). Each had an X press, a 4.3.0
version reply and an X release. The checker also matched both recorded writes.
Cyclist showed only left X changed during the session. After restoration, a new connection
confirmed all four original assignments and all 23 visible fields matched the backup.

## Pixel change and restore

**Measured on 2027-01-01.** In Cyclist 5.4.8 the owner loaded both wireless levers. The Pixel
reported ST-R7170-L and ST-R7170-R 4.3.0, RD-R7150 4.4.0, FD-R7150 and BT-DN300 4.2.0.
The four assignments matched the reopened backup. A local script checked the pending values
and tapped Apply once per operation. Cyclist handled the wireless destination and the write.

| Button | Before | Fresh connection after change | Fresh connection after restore |
|---|---|---|---|
| Left X | Front shift up | Front Shift Next | Front shift up |
| Left Y | Front shift down | Front shift down | Front shift down |
| Right X | Rear shift down | Rear shift down | Rear shift down |
| Right Y | Rear shift up | Rear shift up | Rear shift up |

**Measured.** The final reading matched all 23 visible fields. Cyclist returned to the bike list.
The screen showed the side and model of each lever. It did not expose a numeric wireless destination.

**Source.** The [reusable command](../tools/buttons.py) checks the selected phone, original backup,
current assignments, firmware and staged change. The owner selects the bike and confirms the tap.
The tool asks for a fresh connection for readback. It cannot verify bike identity or a reconnect
from the screen alone. It rechecks all four pending assignments and the Apply position after confirmation.
Simulations cover the 36 single changes from the original layout and their 36 restores.

## Native left X trial

**Measured on 2027-01-01.** On the same RD-R7150, the [Mac tool](../tools/native_left_x.py)
sent the two [recorded requests](#offline-switch-check) in separate owner-authorized sessions.
Before each request it reopened the original backup, checked the setup reply and read both
ST-R7170 levers at firmware 4.3.0. It saved and reopened the four live functions.

| Reading | Left X | Left Y | Right X / Y |
|---|---|---|---|
| Before change | Front shift up | Front shift down | Rear down / up |
| Cyclist reconnect and Mac pre-restore check | Front Shift Next | Front shift down | Rear down / up |
| Cyclist reconnect after restore | Front shift up | Front shift down | Rear down / up |

**Measured.** The checker marked both replies uncertain. It sent no retry. During restore
it expected Y and observed an X press with code 15 and X release with code 2. The first
mismatch was not isolated. A fresh Cyclist connection confirmed each result independently.
Only left X changed among 23 visible fields. All 23 matched after restoration.

**Source.** The revised [checker](../di2/src/switch_trial.cpp) requires the same paddle on
press and release, the exact settings echo and the expected old and new assignments.
The tool requests separate reads of both levers after a match. All four assignments must agree.

**Measured offline on 2027-01-02.** A mock Bluetooth client ran the pinned session opener
and closer with the recorded change and restore and simulated post-write reads. Each session
sent one setting request. Tests also rejected single-bit changes at every position in the
request, press, echo and release fixtures. A matching left lever cannot hide a changed right lever.

**Unknown.** The revised checker and immediate readback still need a live trial. Recovery after
abrupt link loss, short writes outside the capture filter and other pairings remain unverified.
The setup reply cannot establish model identity. The owner confirms the bike and components.

**Source.** The [partial backup](../website/app/backup.js) lacks the active mode, position control,
directional limits and pairing data. Evaluate those gaps separately for each later operation.

**Source.** The optional [offline filter](../tools/switch_log.py) reads Android btsnoop UART
records and selects complete ATT requests and notifications with the switch prefixes. It checks
link and characteristic handles for consistency. The verifier checks the entire exchange before
saving the filtered file. The importer was tested with synthetic log records.

**Source.** The [general checker](../di2/src/switch_trial.cpp) takes two live X/Y pairs at
the same position. It rejects unknown functions and zero or two edits. It preserves the other
paddle and packs C and S as NONE. The [Mac tool](../tools/native_buttons.py) requires a matching
[round trip](../tools/README.md#verify-a-recording) for any new transition, regenerates the request
from the verified live values and compares it byte for byte before sending. Only the original
pairing and four starting assignments are supported. A simulated right Y change and restore
exercise the second high-bit field. No additional write has been measured on the bike.

## Operation files

**Source.** The [file reader](../website/app/backup.js) builds `ritzel-operation-v1` from a
timestamped Cyclist backup for the reference firmware and two later, separately timed readings.
It retains all three inputs and rechecks the selected group on reopen. Each listed value must
agree across both readings. Shared Cyclist fields must also match.

| Group | Required readings |
|---|---|
| Paddles | All four live functions |
| Rear adjustment | Rear offset |
| Wireless | Transmission mode |
| Multi-shift | Interval, up and down limits, raw switch mask |
| Gear position control | Cassette and both front rules |

**Guess.** The comparison uses the visible Cyclist limit for the up direction only.
A matching group cannot establish the meaning of individual mask bits, prove both sessions
came from one bike or establish the full effects of a change. Only the original Cyclist
backup is accepted by the Left X tool.

**Measured offline.** The capture filter rejects short switch values, partial switch prefixes
on an identified handle and inconsistent packet lengths in synthetic trials. It cannot
establish what an interrupted write did on the bike.
