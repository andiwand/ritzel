# Changelog

## Unreleased

- Compare a backup, live paddle functions and a later Cyclist reading in one view.
- Rehearse shift intervals, one-step adjustments and restoring left X on a copy of a backup.
- Recognize additional wireless labels and report disabled multi-shift without assuming hidden values.
- Check recorded left X exchanges offline in C++ and WebAssembly. Real bikes remain read-only.
- Clarify that each planned change requires a verified backup of all settings it can affect.
- Recognize Front Shift Next, RD function and D-FLY 1–4 in the Mac paddle check.
- Save live paddle functions on macOS and compare them locally with a Cyclist file or backup.
- Import and compare Cyclist assignments for RD function and D-FLY channels 1–4.
- Save two matching Cyclist readings in a partial backup. Rehearse a change on a copy, undo it and check a later reading.
- Record UTC capture times so readings from the same day can be distinguished.
- Read 23 fields from Cyclist on Android, including switch assignments, and compare two local files offline.
- Explain how to load ST-R7170 versions and why a listed release may be missing in Cyclist.
- Show the reported front position and label small and large on 2×12 bikes.
- Compare all four live paddle functions with a local Cyclist file on macOS when both levers are identified.
- Avoid flashing a warning for brief gaps between valid gear readings.
- Show left and right shifter battery levels and explain what to try when levels are missing.
- Preview the 46/36 chainring option in the demo.
- Inspect wireless switch codes in recorded reports with the C++ and Python decoders.
- Check component firmware against a dated offline list, automatically or by entering versions from E-TUBE.
- Try S1/S2 profiles, gear ratios, shift points, button assignments and timed multi-shifts on the demo bike.
- The demo now includes wireless settings, simulated shifter pairing and maintenance status.
- Leaving the demo resets edits. Back closes one screen at a time and returns focus to the previous control.
- The web app warns about invalid readings. Both demo derailleurs now show all 37 positions from −18 to +18.
- Gear and battery labels fit narrow screens, including double-digit gears.
- The site builder validates each build before replacing the previous site and refuses unrelated files.
- Offline caches are now separate for each installation path.
- Web Bluetooth and Python preserve newer notifications when an initial read arrives late.
- Ignored packets no longer clear errors from invalid readings.
- The web app runs offline and includes a five-component demo with editable settings.
- Verified read-only Bluetooth and reconnecting in Chrome on macOS with an RD-R7150.
- Python supports offline simulation and decoding, with optional Bluetooth through Bleak.
- Kotlin, Swift and JavaScript packages simulate readings and connection failures.
- The Android app has a start screen and uses the new Ritzel logo as its launcher icon.
