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

**Source.** Cyclist 5.4.8 separates loading switch settings, writing them and receiving a wireless
write response. [Shimano's instructions](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=89)
describe a lever press during application. Skipping the press leaves that unit unchanged.
The [Cyclist FAQ](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html) describes Front
Shift Next. The local rehearsal uses it as an example. Its live function code is unverified.

**Proposed verification.** Confirm the affected lever and preserve both X and Y. Distinguish a
write response from a fresh read after reconnecting. Check both levers and every other field
against the original. If the result is missing or different, stop and read again before considering
recovery. Never retry a write automatically.

**Unknown.** The backup lacks the active mode, gear position control, separate directional
limits and pairing data. It cannot restore the full system. The app has no real-bike write path.
