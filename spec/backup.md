# Cyclist backups and readback

**Measured on 2027-01-01.** Two [separate connections](bike.md#local-comparison) to the same
RD-R7150 gave matching readings on the Pixel. The first record came from replaying filtered
screens. The second came from the visible screens on a new connection. Both used Cyclist 5.4.8.
These are independent sessions with the same client. Direct reads of saved settings by Ritzel
remain unverified.

**Source.** The [file reader](../website/app/observations.js) accepts 23 fields. They cover five
model and firmware pairs, chainrings and cassette, six S1/S2 preview values, three multi-shift
fields, two adjustments, four button assignments and wireless mode. The [backup](../website/app/backup.js)
requires two Cyclist captures with matching known values and compatible tooth counts. It excludes
notes and rejects duplicate timestamps. Older files may have only a date. Different timestamps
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

**Source.** Cyclist 5.4.8 defines ANT, Bluetooth LE, both and off in `WirelessMode`.
**Measured.** Only the combined mode was seen on this bike. The other labels and disabled
multi-shift were tested with synthetic screens. Available choices and recovery remain unknown.

## Wireless buttons

**Source.** The [Mac tool](../tools/README.md#run-one-check) exports only four live functions after
automatic side detection and a confirmed disconnect. The web app compares those four fields only.
It excludes live reports from backups and from saved-setting verification.

**Measured.** In a second trial Chromium and WebKit compared the direct Mac export with a fresh
Cyclist reading while left X was remapped. All four functions matched. Only left X differed from
the backup. After restoration in Cyclist, a new connection confirmed all 23 original fields.
Ritzel saved and reopened the two matching Cyclist readings from before and after the trial.

**Source.** Cyclist 5.4.8 separates loading switch settings, writing them and receiving a wireless
write response. [Shimano's instructions](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=89)
describe a lever press during application. Skipping the press leaves that unit unchanged.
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

**Source.** In Cyclist 5.4.8 both ST-R7170 models define X as A and Y as B. The shared wireless
setter packs four conditions together (A, B, C and S). For each missing entry,
`STSWUnit.setLoadedValueIfEmpty` takes the matching button's loaded value, or `NONE` if no
button matches. C and S have no corresponding button in these two models. The fallback uses
the app's ordinary value for `NONE`. Do not substitute a wireless event code for it.

**Source.** `CustomizeSwitchPresenter.onReceiveWriteResponse` checks the pairing field and
uses the response to update the unit's settings in memory. A refreshed overview can therefore
reflect the response. The separate read after reconnecting verifies persistence.

**Measured.** Chromium and WebKit reviewed the saved trial files. The live reading fell between
the two Cyclist captures. Only left X differed during the check. The final 23 fields matched.
The files contain no bike identifier, so the owner must verify they came from the same bike.

## Offline switch check

**Source.** In Cyclist 5.4.8, `DcasWUnitDataLink.setWirelessSwitchCondition` takes a routing
argument separate from the pairing position. The internal `41 20` command packs four conditions
in A, B, C, S order. Two bytes contain pairs of low nibbles. A third holds two high bits per
condition. The settings model uses 0 for Front up, 1 for Front down, 18 for Front Shift Next
and 15 for NONE. The corresponding [live codes](telemetry.md#wireless-switch-reports) for the
first three are 2, 3 and 15.

**Source.** `DcasWInformationReceiver` clears cached switch reports before a write. It correlates
a `41 18` report with a `41 22` version event for the same pairing position. It passes 200 to
the cache fetch. This does not establish a Bluetooth timeout or the order of arrival. The completion
path checks status 3. For lever version 4.3.0 the expected version bytes are `43 00`.

**Guess.** The [offline model](../di2/src/switch_trial.cpp) assumes nine-byte internal events,
NONE for C and S in the request, absent C and S in the report, and one active paddle.
Synthetic tests cover the change and undo, wrong slot, missing or conflicting data and interruption.
Matching these events does not prove that the bike accepted or saved a change.

**Unknown.** The trials captured no actual request or reply. Verify routing, unused fields,
timing and replies during a Cyclist change and restore. After interruption, reconnect and
read the setting before deciding how to recover. Never retry automatically.

**Scope.** The backup lacks the active mode, gear position control, separate directional
limits and pairing data. It cannot restore the full system. The app has no real-bike write path.
