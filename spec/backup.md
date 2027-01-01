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

**Unknown.** The trials recorded screen values and live taps, without the actual wireless
request and reply. Verify the target, all four conditions and the reply against a single
Cyclist change and restore. Check interruption handling offline. Never retry a write automatically.

**Scope.** The backup lacks the active mode, gear position control, separate directional
limits and pairing data. It cannot restore the full system. The app has no real-bike write path.
