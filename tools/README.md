# Local checks

## Read Cyclist screens

Use `python3 -m tools.cyclist` from the repository root with Python 3.11+ and Android platform tools
on your path or under `ANDROID_HOME`.
Connect one authorized Android device. If a watch or emulator also appears in ADB, select the
phone locally with `ANDROID_SERIAL`. The reader targets the English Cyclist 5.4.8 layout
on a Pixel 9 Pro and the five [tested components](../spec/bike.md). It never taps or writes to the bike.

1. With the bike stationary, connect in Cyclist. Shifting may pause until you disconnect.
2. Open **Customize → Switch**. At each **Load current setting** prompt, hold a paddle on the indicated lever as directed.
   Wait for both assignments to load. Press Enter on the computer to read each requested screen.
   Skip unavailable screens with `s`. Skip any page with pending edits.
3. Return to the **Update** tab to see all five versions. Never start an update or apply settings.
4. Read multi-shift, the selected tooth counts and the profile preview without changing any selection.
   Scroll down in **Customize** until Wireless settings is visible. Finish on **Maintenance**.
5. Disconnect in Cyclist and check normal shifting before riding.
6. Repeat in a new connection for a [partial backup](../README.md#back-up-cyclist-readings).
   Open the two files from `data/` together on the Ritzel start screen.

The tool reads the visible Android interface in memory. It saves only the UTC time, source and recognized
fields. A dash leaves firmware unknown. The Bluetooth LE version is separate. Profile values come
from the S1/S2 preview. The tool recognizes front and rear shifts, Front Shift Next, RD function,
D-FLY channels 1–4 and wireless mode labels. With multi-shift off, its interval and limit stay
unknown. The active shift mode is also unknown.
Keep each run on one bike. Files exclude identifiers, so Ritzel cannot verify which bike they came from.
These files cannot restore settings.

## Change a button through Cyclist

Use English Cyclist 5.4.8 on a Pixel 9 Pro, Python 3.11+, Node 22.12+ and ADB. Keep your own
bike stationary on a stand. Shifting pauses during setup. Confirm that the proposed functions
leave you with the controls you need. **Only left X to Front Shift Next and back has a live write test.**

1. Make a fresh [timestamped backup](../README.md#back-up-cyclist-readings) of the same bike.
   Select the Pixel in ADB. The files cannot identify the bike.
2. Run the change command below. Connect in Cyclist and load both levers under Switch. Show Update
   when prompted. The tool saves and reopens the four assignments and five component versions.
3. In Switch, edit only the requested paddle. Leave opposite assignment off. Confirm the picker.
   Keep the screen still. Do not tap Apply yourself.
4. Type `APPLY` to authorize one tap. The tool rechecks the screen, including the other three buttons.
   Hold a paddle on the indicated side when Cyclist asks. Disconnect, reconnect and reload both levers.
5. Check the readback. To undo, disconnect and run restore with the **same** backup, button and
   changed function. Select the original function at the prompt. After each session, disconnect
   and check normal shifting.

```sh
python3 -m tools.buttons change data/backup.json "Left X" "Front next"
python3 -m tools.buttons restore data/backup.json "Left X" "Front next"
```

Choose one of `Left X`, `Left Y`, `Right X` or `Right Y`. Use the function names in the
[table](../spec/backup.md#button-codes). Cyclist must enable Apply for the exact proposed edit.
The earlier `tools.left_x` command still works for the original four assignments.

If interrupted, reconnect and read the actual assignments before deciding how to recover.
Never repeat Apply based on a timeout. Compare all 23 fields in Cyclist.

## Check Di2 login, settings and paddles on macOS

This optional tool tested [one RD-R7150 with ST-R7170 levers](../spec/access.md#live-buttons).
The website and regular Bluetooth adapters never run it.

### Prepare

Use a Python 3.11+ virtual environment on the Mac. From the project root, install the BLE adapter
and the Mac dialog bindings. Keep the separate [Swift Click checkout](https://github.com/benoitzelsmann/swift-click)
at the tested revision. It uses [GPLv3](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/LICENSE)
and is excluded from Ritzel's packages.

```sh
python -m pip install './di2[ble]' pyobjc-framework-Cocoa
git clone --no-checkout https://github.com/benoitzelsmann/swift-click.git build/swift-click
git -C build/swift-click checkout --detach d6c4da2bd07d02a42763b5bc860d784a047830ac
```

### Run one check

1. Secure your stationary bike on a stand. Disconnect Cyclist and other clients. Verify normal shifting.
2. Wake the bike and choose one command below. The scanner waits up to one minute.
3. Check the displayed name. Cancel if unsure. Enter the bike's passkey only in the secure Mac field.
   Approve an OS pairing prompt only for your bike.
4. Wait for disconnection and verify normal shifting before riding. If unsure, check Bluetooth on the Mac
   and follow [Shimano’s connection guidance](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html).

**Login only** — `python -m tools.check_login` requires two positive replies in order, then disconnects.
A refusal ends the attempt. Check the bike and passkey in Cyclist before any further check.

**Direct settings** — `python -m tools.check_login --settings` listens for [setup readings](../spec/settings.md).
**Shifting pauses briefly.** Leave the paddles alone. After exit and disconnect, the tool saves the UTC
time and consistent fields in `data/settings-*.json`. It skips empty readings. Open one or two files on
the start screen, or compare one with a Cyclist reading or backup. Compare gearing, interval, adjustments and wireless mode when present.
Chainrings and cassette were missing in [two bike checks](../spec/settings.md#bike-check). For battery charge, use the
standard Bluetooth reading. The two setup tags have no confirmed meaning.

**Rear unit reads** — `python -m tools.check_login --unit-settings` is experimental.
Use only the reference RD-R7150 setup. **Shifting pauses.** Leave the paddles alone.
The tool requires the usual owner login and a setup reply matching 4.4.0. It requests
[these eight values](../spec/settings.md#rear-unit-reads) once each, in order. A timeout,
unexpected row or interrupted session stops the check. It sends no setting changes.

After exit and disconnect, recognized values go to `data/units-*.json`. Open two files from
separate sessions with the original Cyclist backup. Check both limit directions even when the
visible limit matches. These are provisional readings. They cannot authorize a change.

**Live paddles** — `python -m tools.check_login --switches` logs in, listens for shifter batteries
for five seconds and opens [button mode](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/docs/DI2.md).
**Shifting stops temporarily.** Wait for “Ready”. Tap one paddle per lever, releasing each fully.
If the bike shifts, stop pressing.

- **Sides detected** — tap in either order. The [battery report](../spec/telemetry.md#shifter-batteries) identifies the levers.
- **Sides unknown** — tap left first, then right. The tool labels the levers in that order.

**Compare with Cyclist** — add `--compare data/your-file.json` to `--switches`. Use a file from
the same bike. The tool checks all four labels before scanning. Without automatic lever identification
it stops before button mode. After disconnecting it compares X and Y on each side.
The [wireless function table](../spec/telemetry.md#wireless-switch-reports) covers the ten options
seen in all four pickers. Five have been verified on the bike, including Front Shift Next.

**Save live functions** — run `python -m tools.check_login --switches --save-switches`.
This also requires automatic side detection. After disconnecting, the tool saves the UTC time and four
recognized functions in `data/paddles-*.json`. Open it alongside a Cyclist file or backup on the start
screen. A difference is saved even if an optional `--compare` check fails. Unknown functions prevent export.

The tool waits up to one minute, requests exit and disconnects. If the connection drops during
exit, the tool discards both readings. To cancel at “Ready”, press Ctrl+C once and wait for
the exit and disconnect checks. If either fails, check the bike before continuing.
The press and release must agree on both codes. [Cyclist’s layout](../spec/telemetry.md#wireless-switch-reports)
defines X and Y. Live readings cannot serve as a settings backup. The tool never changes settings,
stores credentials or retries a login.

**Lever versions** — `python -m tools.check_login --lever-versions` checks ST-R7170 firmware
4.3.0 and both assignments per lever. It requires automatic side detection. Press and release
one paddle on the requested side within 90 seconds of each prompt. The same comparison and
export options apply as for `--switches`.

## Verify a recording

The native tool has built-in requests for the [measured left X trial](../spec/backup.md#native-left-x-trial).
Other assignments need a private recording from the same pairing. First verify the change and
undo in Cyclist, including persistence after reconnecting. Use the original four assignments
and [tested firmware](../spec/backup.md#pixel-change-and-restore).

```sh
python -m tools.native_buttons verify data/backup.json "Left X" "Front next" --recording data/switches.json
```

`verify` works offline. For your own Android btsnoop file containing one trial, replace
`--recording data/switches.json` with `--snoop data/trial.log`. The filter accepts complete,
unfragmented switch exchanges on one connection. It saves only validated switch events with
relative times under `data/`. Raw logs can contain credentials. Keep them private and local.
The live commands accept only the filtered file.

The filtered file is a JSON array of 16–64 switch events, at most 16 KiB.
Each event contains only increasing relative microseconds (`us`), `kind` and a hex characteristic
`value`. Each exchange has four events in order. The capture labels are `request`, `paddles`,
`version` and `paddles`. The third event is a settings echo on writes. Include the two original
lever reads, any matching repeated reads, then the change and undo. See the [measured
format](../spec/backup.md#offline-switch-check). Never share raw Bluetooth logs.

A matching file establishes consistency with the protocol model. It cannot prove the source,
bike identity, or persistence. Without both verified directions, stay in Cyclist.

## Change a button directly on macOS

**Experimental.** [One pairing tested](../spec/backup.md#native-left-x-trial). Use the Mac
[setup](#prepare) above and Node.js. The owner must confirm the same bike and components.
The live checks cover pairing positions, firmware replies and paddle functions. They cannot
identify the bike or verify every model.

Use `tools.native_buttons` with the same arguments as for verification and replace `verify` with
`change` or `restore`. Keep the same recording for both. The example below uses the built-in
left X shortcut. Follow the indicated side for other buttons.

1. In Cyclist, check the [tested components](../spec/bike.md) and make a fresh
   [backup](../README.md#back-up-cyclist-readings) with left X on Front shift up.
   Disconnect Cyclist. Keep the bike on a stand and check normal shifting.
2. Run `python -m tools.native_left_x change data/backup.json` with that file. Check the bike
   and target in the login dialog. Shifting pauses during setup.
3. Follow the prompts for both levers. The tool saves and reopens the current functions before
   sending one request. Hold one requested paddle for a second, then release. After a matching reply,
   tap one paddle on each lever when prompted. All four assignments must match.
4. Wait for disconnect. Reconnect in Cyclist, load both levers and compare with the backup.
   Only left X should have changed to Front Shift Next. Disconnect and check shifting.
5. To undo, use `python -m tools.native_left_x restore data/backup.json` with the original
   backup. Repeat the checks. All 23 visible fields should match.

**If interrupted or uncertain**, never repeat the write based on a timeout or a missing reply.
Read both levers in Cyclist first. If only left X differs, the original choice is Front shift up.
Check the other fields, disconnect and confirm normal shifting before riding.

## Review a settings trial offline

Run `python -m tools.setting_trial data/trial.json` with the local Python binding.
Use six lists of [Cyclist model samples](../spec/settings.md#cyclist-command-model) in order.
Use tags with their parameters, except for the ten-byte mode report. The example is synthetic.

```json
[
  ["0b5403", "0b6402ff", "0b6c03"],
  ["0b5403", "0b6402ff", "0b6c03"],
  ["0b5004000000"],
  ["0b5404", "0b6402ff", "0b6c03"],
  ["0b5003000000"],
  ["0b5403", "0b6402ff", "0b6c03"]
]
```

Use the same group for both original reads, readback and recheck.

- Multi-shift includes speed, both limits and the switch mask.
- Wireless includes only the mode.
- Rear adjustment requires a single step and maximum 18.
- Active mode uses the complete ten-byte `00 0B 00` status report for all four readings. The trial checker accepts rear mode changes only.
- The drivetrain model includes chainrings, cassette, two gear-position rows and eight
  [map rows](../spec/settings.md#shift-maps). Include all twelve samples in each read.
  Both primary directions of a mode must use the same representation. Include the front interval
  in every reading when checking it.

The original reads must agree. The checker compares the recorded change with readback,
then checks the undo and final reading against the original. It rejects changes to both
limit directions, multiple bits or multiple fields. It cannot verify independent sessions,
bike identity, the full scope of a hardware change or whether a shift map is rideable.

Keep raw logs private. The tool never sends commands.

## Local Chrome setup on macOS

This optional unpacked extension opens a separate setup tab. Its only permission is
[Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging).
There is no local server. The published website has no access to the host.

1. Complete [Prepare](#prepare) and install Node.js 22.12 or newer. Activate that Python environment.
2. Run `python -m tools.browser_setup`. In `chrome://extensions`, enable developer mode and
   load `build/ritzel-extension` as an unpacked extension.
3. Copy the extension ID shown by Chrome. Run `python -m tools.browser_setup --register EXTENSION_ID`
   with that ID. Keep the project and environment in place. Rebuild and reload after changes.
4. Open Ritzel from the toolbar. Follow the [stationary bike checks](#run-one-check).
   Choose one action and confirm the bike and passkey in the Mac dialog. For paddle identification,
   tap one button per side when prompted. Files go to `data/` after disconnect.

The only change offered is the [tested Left X trial](#change-a-button-directly-on-macos).
Use the original timestamped Cyclist backup in either direction. A separate Mac confirmation
is required each time. The tab remembers an unresolved session across reloads. If interrupted,
let the worker exit, read both levers in Cyclist, check the backup and verify normal shifting.
Never repeat an uncertain change. The browser flow has only been simulated.

To remove the integration, remove the extension and the two files created by registration.

- `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/at.stefl.ritzel.json`
- `build/ritzel-host`

## Compare front recordings

Run `python -m tools.front_settings BACKUP FIRST SECOND` with two independent JSON files.
This offline tool accepts eleven pairs of hex strings per file. Each pair contains a
[front request body](../spec/settings.md#shift-maps) and the reply parameters only.
For instance, `["32ac00010000", "0001fe02"]` represents two compensation steps.

Include chainrings, adjustment, interval and both directions of both modes in both map families.
The reference projection expects semi-synchronized S1 and synchronized S2. Both recordings must
agree on every row. The tool compares six projected values with the Cyclist backup. It cannot
establish device identity, session independence or the front unit’s transport address.

## Import gear use on macOS

Save a full English Cyclist 5.4.8 **Gear usage rate** screenshot with TOP and LOW selected.
Run `python -m tools.maintenance data/screen.png YYYY-MM-DD` with the capture date.
Swift and Apple Vision read the image locally. The output contains only the date, percentages,
format and an empty fault list. Check all 14 percentages against the image. Rounded rear values
may total slightly more or less than 100%.

Open the JSON in **Gear use and fault history** on the website. To record a fault manually,
enter its date and E or W code, then download the file. Reopen it before adding more entries.
The journal never reads or clears device faults or resets counters.

## Review firmware locally

Use a base APK from your own Cyclist installation, Java and Android SDK build tools.
Put `apksigner` and `aapt` on your path or install build tools 36.0.0 in `ANDROID_HOME`.

```sh
python -m tools.firmware data/etube/play/base.apk
```

The tool checks the package and the reference signing certificate, then saves a small JSON
v2 inventory in `data/`. It checks embedded versions, hardware fields and lengths, then
records metadata and SHA-256 digests. Generate inventories yourself. The browser checks
image bytes against this editable file and cannot authenticate the signer itself.

### Find a downloaded image

In Cyclist, use the download icon on **Update**. The app keeps downloaded images private.
In Professional on Windows, use **Setting / Help → Latest version check**. Some V5 installations
report a folder at `%ProgramData%\E-TUBE PROJECT Professional V5\FW`. See the
[source and limits](../spec/firmware.md#where-updates-come-from). Leave the files unchanged.

In the website or local Chrome tab, open **Plan or verify a firmware update → Find and inspect
firmware files**. Select original `.dat` files or their immediate folder. The browser checks up
to 32 images locally. For the five known images it requires an exact reference digest. For other
versions, even a matching name, header and size cannot verify origin.

### Check one component

1. Open a timestamped backup and, optionally, an APK inventory. Save a check for one unit.
   Reopen the check alone. Keep the backup. Neither file can roll back firmware.
2. Select the connection. For a lever, Professional supports USB via the SM-PCE02 directly
   or through the wired network. Cyclist uses Bluetooth with the lever wired through the
   battery or a junction. The optional **Wiring and USB adapter check** only inspects the
   device information reported by the browser. It then asks the browser to forget the adapter.
3. For an optional memory rehearsal select each original `.dat` or the APK and its v2
   inventory together. Rehearsal does not test the protocol or hardware recovery.
4. Compare the unit and both versions shown by E-TUBE with the saved check. Verify pairing
   compatibility in E-TUBE before any installation. Only Shimano’s software performs the update.
5. After reconnecting, enter the unit and reported version to check that one value.
   For a full comparison open the saved check with a fresh 23-field Cyclist reading.
   Check pairing and shifting separately before riding or making another change.

See [firmware evidence and limits](../spec/firmware.md). Updating either ST-R7170 lever
disables Ritzel’s current button write checks until that firmware is verified separately.
