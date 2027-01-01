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

## Change left X through Cyclist

This separate command can tap **Apply** in English Cyclist 5.4.8 on a Pixel 9 Pro. It checks
the [tested setup](../spec/backup.md#pixel-change-and-restore) and needs Python 3.11+, Node 22.12+
and ADB. Use a stationary bike on a stand. Shifting pauses during setup.

1. Make a [timestamped backup](../README.md#back-up-cyclist-readings) with left X on Front shift up.
   Verify the bike and select the phone in ADB. Files contain no bike identifier.
2. Run `python3 -m tools.left_x change data/backup.json` with that file. Connect in Cyclist,
   load both levers under Switch and show Update when prompted. The tool saves and reopens
   the four assignments and five component versions locally before proceeding.
3. Select **Front Shift Next** for left X only. Leave “Assign opposite function to Y” unchecked.
   Confirm the selection in the picker. Leave the Switch screen visible without tapping Apply.
4. Type `APPLY` in the terminal to authorize a single tap. Keep the screen still. Follow Cyclist’s
   left lever prompt. Disconnect, reconnect and reload both levers to compare the result.
5. To undo, disconnect and run `python3 -m tools.left_x restore data/backup.json` with the original
   backup. Select **Front shift up** when prompted. Verify the new reading, disconnect and check shifting.

If interrupted, reconnect and read the actual assignments before deciding what to do. Never repeat
Apply based on a timeout. If other settings changed, check the full backup in Cyclist.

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
the start screen, or compare one with a Cyclist reading or backup. Only chainrings and cassette overlap.
Both were missing in [two bike checks](../spec/settings.md#bike-check). For battery charge, use the
standard Bluetooth reading. The two setup tags have no confirmed meaning.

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
seen in the left X picker. Five have been verified on the bike, including Front Shift Next.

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
