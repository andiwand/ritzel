# Plan

## Goal

Match [E-TUBE PROJECT Cyclist’s bike functions](spec/cyclist.md) for the RD-R7150 in a browser,
except firmware updates. Keep settings, readings and backups on the device.
Use Shimano's app for firmware updates and recovery.

## Foundation

- [Installable web app](website/) and [design](design/ritzel.html). Settings work only on the demo bike.
- Offline firmware and [Cyclist screen comparisons](tools/README.md#read-cyclist-screens).
  See the [feature checklist](spec/cyclist.md).
- [C++23 library](di2/) with [read-only decoders](spec/telemetry.md) including offline switch reports, a five-component simulator
  and packages for JavaScript, Kotlin, Swift and Python.
- [Bleak on macOS](spec/access.md) received gear and battery data and reconnected after a drop.
  Chrome on macOS read both shifter levels after Cyclist. Kinora confirmed the rear gear and battery.
- The Mac check verified [owner login and a remapped lever](spec/access.md#live-buttons).
  Full settings reads remain open.
- Android scaffold. Native apps may follow if browser access is limited.

## Steps

Verify each step on the real bike before moving to the next. Repeat step 2 for each kind of change.

### 0. Look at the bike (done)

[Cyclist and Kinora reference](spec/bike.md) recorded. Private notes and screenshots cover the five components,
firmware, adjustments, switch assignments, both shift profiles, multi-shift and gear usage.

### 1. Connect and show what is there (current)

- Check [browser access](spec/access.md#browser-test) during rear shifts, sleep and connection loss
- Explain connection failures and how to recover, including when another app holds the connection
- Check when shifter battery levels arrive. [Kinora confirmed both chainrings](spec/bike.md#kinora)
- Verify component inventory and version comparisons
- Check access to the bike's error log separately from packet errors
- Test each screen with the simulator, including disconnects and missing data

**Done when** the start page shows the real bike and its battery, reconnects after sleep and lets go on disconnect.

### 2a. Can we read one setting?

- The Mac read left X as 2 before remapping and 15 afterward. Check a second pairing
  and the separate firmware response before using these readings in a settings backup
- Normal shifting returned after a clean exit. Verify recovery after a Bluetooth drop and app exit
- Keep setup separate from listening for gears. Never reconnect to setup automatically

**Done when** the assignment matches and normal shifting returns after disconnect, loss of Bluetooth and app exit.
If this fails, keep Ritzel read-only or stop development. Kinora stays independent.

### 2b. Back up the affected settings

- [Partial backup](spec/backup.md) tested on two separate Cyclist connections. All 23 values matched.
- Identify every value the operation can change, including fields sent together. For a lever,
  preserve both X and Y and verify how the device handles unused fields.
- Keep each operation read-only while its scope or recovery is unclear. Expand the full backup
  separately to cover directional limits, position control, active mode and pairing.

**Done when** two independent reads from the same bike, saved and reopened, agree with Cyclist
and each other on every affected setting, model and firmware version. Verify how to restore each
value. Ignore timestamps and live readings. Unrelated settings do not block this write.

### 3. Buttons

- [Cyclist changed and restored left X](spec/backup.md#wireless-buttons). Fresh reads confirmed both changes.
- Check the other pickers, physical switch mapping and function codes
- [Offline checks](spec/backup.md#offline-switch-check) cover both directions and interruptions.
  Verify routing, unused fields and responses on a Cyclist change and restore before a Ritzel write
- Save the current value, change one setting, read it back and show both. Offer undo and restore from the backup
- If interrupted, read the actual value before doing anything else. Never retry a write automatically

**Done when** a button was changed and restored, and Shimano's app shows the same.

### 4. Shift modes

- Chainrings, cassette, S1/S2 profiles, shift maps, compensation, interval and position control
- Multi-shift and shift speed

### 5. Fine adjustment

- Verify battery and setup requirements. Adjust rear and front one step at a time with the original value visible.

### 6. Wireless and maintenance

- Verify transmission modes, device naming and shifter pairing. Prove recovery before changing connectivity.
- Check every remaining item in the [feature checklist](spec/cyclist.md) against E-TUBE on the bike.

## Before supporting changes

- Check Shimano's terms and warranty before step 3.
- Restrict changes to tested models and firmware. Other combinations stay read-only.
- Decide who will use Ritzel and which settings matter most. Confirm the name and Android package
  before publishing on Google Play.
- Start with the RD-R7150. Other bikes need separate tests. Keep the app and logo brand-neutral
  and Shimano-specific protocol code in `di2/`.

## Platforms

- Web first. Bundle assets locally and offer Bluetooth only in a secure context after the owner chooses a bike.
- Keep protocol logic in C++. Each platform handles permissions, selection, pairing and connections.
- Follow [Almucantar](https://github.com/andiwand/almucantar#repository-layout) for packaging.
  Test each binding with the same samples. Verify readings on the RD-R7150 before reusing them in Kinora.
