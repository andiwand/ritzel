# Changelog

## Unreleased

### Firmware review and write checks

- Inspect local Cyclist firmware inventories and compare one target version and 22 other fields after an update.
- Check firmware headers and rehearse a transfer and restore in browser memory.
- Inspect local .dat files and compare known images with the reference APK.
- Check SM-PCE02 visibility, select a wiring route and compare versions shown by E-TUBE.
- Keep Bluetooth LE versions separate from component releases.
- Simulate pressing each shifter to read its buttons and holding a paddle to apply or undo a change.
- Read back both levers after a native change and prevent concurrent local setup sessions.
- Verify Cyclist 5.4.8 and the foreground window before tapping Apply on the Pixel.

### Local setup and recovery

- Add optional Chrome setup on macOS with owner login, paddle identification and the experimental Left X trial.
- Save matching groups from two rear or paddle readings and compare them after a change.
- Search demo buttons, flag shared functions and rename, copy or reset shift profiles with undo.
- Show gear visits, battery readings and packet warnings. Import Cyclist gear use and record faults locally.
- Check front recordings, relative compensation, mode changes and single rear adjustment steps offline.

### Rear derailleur settings

- Request eight provisional readings on macOS and compare two sessions with a Cyclist backup.
- Check recorded gearing, gear-position rules and shift-map changes and restores offline.

### Offline settings

- Rehearse all 18 non-firmware fields in the reference backup, including S1/S2 and gearing.
- Compare a backup with two later Cyclist readings or two Di2 setup sessions.
- Require capture times on both readings for new same-day backups.
- Review recorded multi-shift and wireless parameters offline, including both directional limits.

### Paddle assignments

- Rehearse all ten functions on any paddle and compare a single change with a backup.
- Check one edit or restore in Cyclist on a Pixel. Direct Mac writes require matching change and
  undo recordings. Only left X to Front Shift Next and back has been tested on the bike.
- Filter a private Android log offline and save only verified paddle exchanges.
- Decode provisional adjustment, multi-shift and wireless readings. Keep both shift limits separate.

### Native left X trial

- Verify both ST-R7170 lever versions and paddle functions on macOS.
- Change or restore left X directly on the tested pairing with a backup and owner confirmation.
- Check that the same paddle was pressed and released, whether X or Y.

### Live readings

- Show raw Di2 battery tags in new and earlier readings. Flag comparisons with no shared values.
- Distinguish missing, unnamed and multiple bikes from Mac Bluetooth scan failures.
- Show provisional mode, chainrings and cassette from 2×12 gear reports. Reject other record types.
- Save partial Di2 settings on macOS and compare gearing with a Cyclist backup in the browser.
- Read gears, battery levels and available model and firmware information over Web Bluetooth.
  Verified connection and reconnect in Chrome on macOS with an RD-R7150.
- Label the reported front position on 2×12 bikes and show both shifter levels when available.
- Keep gear and shifter battery reports independent when initial reads race with notifications.
- Preserve warnings across unrelated packets and avoid flashing a warning during brief gaps.
- Compare component firmware with a dated offline list. Explain missing ST-R7170 versions and wired updates.

### Backups and offline checks

- Check a left X change or restore against a backup and tap Apply once through Cyclist on the Pixel.
- Import 23 fields from Cyclist on Android and save two matching readings in a partial backup.
  Record UTC capture times and flag incompatible shift points, including reversed ratios.
- Compare a backup, live paddle functions and a later Cyclist reading in one view.
- Check a left X change against the backup and show the original Cyclist choice when only left X differs.
- Rehearse left X, shift intervals, multi-shift limits and one-step adjustments on a copy. Undo leaves the file intact.
- Recognize wireless modes, disabled multi-shift, Front Shift Next, RD function and D-FLY 1–4.
- Export four live functions on macOS after automatic lever identification and disconnect.
  Discard incomplete taps and readings interrupted during button mode exit.
- Replay recorded left X changes and restores offline. Check the request, press, settings echo and release.
- Check recorded ST-R7170 reads against the pairing position and 4.3.0 firmware reply.
- Report the failed stage of a Mac check and finish disconnecting when cancelled.

### Demo and apps

- Follow steps on the start screen to change a setting in Cyclist, including the press on both shifters for buttons.
- Press each demo shifter once to load its buttons, then hold a paddle to apply or undo a change.
- Try a five-component demo with S1/S2 profiles, 46/36 chainrings, shift points, timed multi-shifts,
  simulated pairing, wireless settings, maintenance and all 37 adjustment positions.
- Use Cyclist’s X/Y labels and match the test bike’s right-hand assignments.
- Reset edits on leaving the demo. Back closes one screen at a time and restores focus.
- Fit gear and battery labels on narrow screens. Install the web app for offline use.
- Clarify the Android preview’s limits on its start screen and use the Ritzel launcher icon.

### Protocol guide

- Play through Di2 conversations, take packets apart and see which settings can be read in an interactive guide.
- Document the protocol and the implementation.

### Library and builds

- Mark initial reads in Kotlin and Swift so they cannot replace newer notifications.
- Simulate readings and connection failures in Kotlin, Swift, JavaScript and Python.
- Decode recorded wireless switch reports in C++ and Python. The optional Bleak adapter retains
  the client for cleanup after a failed disconnect.
- Validate builds before replacing a site, preserve unrelated files and isolate offline caches by installation path.
