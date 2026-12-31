# Changelog

## Unreleased

- Check component firmware against a dated offline list, automatically or by entering versions from E-TUBE.
- Try S1/S2 profiles, gear ratios, shift points, button assignments and timed multi-shifts on the demo bike.
- The demo now includes wireless settings, simulated shifter pairing and maintenance status.
- Leaving the demo resets edits. Back closes one screen at a time and returns focus to the previous control.
- The web app warns about invalid readings and shows the full demo adjustment range.
- Gear and battery labels fit narrow screens, including double-digit gears.
- The site builder validates each build before replacing the previous site and refuses unrelated files.
- Offline caches are now separate for each installation path.
- Web Bluetooth and Python preserve newer notifications when an initial read arrives late.
- Ignored packets no longer clear errors from invalid readings.
- The web app runs offline and includes a five-component demo with editable settings.
- Read-only Web Bluetooth support awaits real-bike testing.
- Python supports offline simulation and decoding, with optional Bluetooth through Bleak.
- Kotlin, Swift and JavaScript packages simulate readings and connection failures.
- The Android app has a start screen and uses the new Ritzel logo as its launcher icon.
