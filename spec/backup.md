# Cyclist backups and readback

**Measured on 2027-01-01.** Two [separate connections](bike.md#local-comparison) to the same
RD-R7150 gave matching readings on the Pixel. The first record came from replaying filtered
screens. The second came from the visible screens on a new connection. Both used Cyclist 5.4.8.
These are independent sessions with the same client. Direct reads of saved settings by Ritzel
remain unverified.

**Source.** The [file reader](../website/app/observations.js) accepts 23 fields. They cover five
model and firmware pairs, chainrings and cassette, six S1/S2 preview values, three multi-shift
fields, two adjustments, four button assignments and wireless mode. The [backup](../website/app/backup.js)
requires two matching Cyclist captures. S2 points must use the selected rings and sprockets.
Ritzel checks that each S2 transition changes the gear ratio in the indicated direction.
The reader rejects notes and duplicate timestamps for backups. Older files may have only a date. Different timestamps
alone cannot prove independence or bike identity. Device identifiers and passkeys are excluded.

**Measured.** Chromium and WebKit exported and reopened the same two records. Changing left X
or the hold limit on an in-memory copy and undoing it left the file unchanged. Tests checked
unchanged, unexpected, missing and additional changes. No command was sent to the bike.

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
and the interval label is visible. The web app can rehearse a limit, multi-shift interval,
S1 or S2 interval, or one adjustment step on a copy. Each check compares all 23 visible fields.

## Wireless mode

**Source.** Cyclist 5.4.8 defines ANT, Bluetooth LE, both and off in `WirelessMode`.
**Measured.** Only the combined mode was seen on this bike. The other labels and disabled
multi-shift were tested with synthetic screens. Available choices and recovery remain unknown.

## Wireless buttons

**Source.** The [Mac tool](../tools/README.md#run-one-check) exports only four live functions after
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

**Source.** The [left X check](../website/app/backup.js) compares a timestamped backup with a
later Cyclist reading. It shows the original picker choice only for the tested firmware and
button layout when left X alone changed between Front shift up and Front Shift Next.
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

**Source.** The command packs four conditions in A, B, C, S order.
Two bytes contain pairs of low nibbles. A third holds two high bits per
condition. The settings model uses 0 for Front up, 1 for Front down, 18 for Front Shift Next
and 15 for NONE. The corresponding [live codes](telemetry.md#wireless-switch-reports) for the
first three are 2, 3 and 15.

**Source.** `DcasWInformationReceiver` clears cached switch reports before a write. It correlates
a `41 18` report with a `41 22` version event for the same pairing position. It passes 200 to
the cache fetch. This does not establish a Bluetooth timeout or the order of arrival.
Comparing byte 4 of `41 22` with 3 supplies a flag for the **read** result. The write callback
receives the pairing position and cached parameters. The flag cannot confirm a write.
For lever version 4.3.0 the expected version bytes are `43 00`.

**Guess.** The [offline model](../di2/src/switch_trial.cpp) assumes nine-byte internal events,
NONE for C and S in the request, absent C and S in the report, one active paddle and
byte 4 equal to 3 in the version event.
Synthetic tests cover the change and undo, wrong slot, missing or conflicting data and interruption.
Matching these events does not prove that the bike accepted or saved a change.

## First write assessment

**Measured.** The owner login, live taps, Cyclist change and Cyclist restore worked on one
RD-R7150 with ST-R7170 levers. The saved files lack the wireless exchange. No Ritzel setting
write has been sent.

**Unknown.** The following checks remain before [a left X trial](../PLAN.md#3-buttons).

| Check | Evidence still needed |
|---|---|
| Target | Verify the wireless unit slot and left pairing position separately on this connection. Check the lever firmware. |
| Scope | Observe change and restore. Verify Y, the unused C and S fields and whether Cyclist sends any further settings. |
| Response | Check event framing, ordering, timing and status against both exchanges. A matching report alone cannot prove persistence. |
| Recovery | Verify setup exit after interruption. Reconnect and read the actual assignments before offering the original value. Never retry automatically. |

**Source.** The [partial backup](../website/app/backup.js) lacks the active mode, position control,
directional limits and pairing data. Evaluate those gaps separately for each later operation.
