<img src="website/icon.svg" width="96" height="96" alt="">

# Ritzel

**Explore Shimano Di2 shifting in your browser.** No account, backend or tracking.

[Open Ritzel](https://andiwand.github.io/ritzel/) · [How Di2 talks](https://andiwand.github.io/ritzel/protocol.html) · [Plan](PLAN.md) · [Changelog](CHANGELOG.md)

| Mode | What you can do |
|---|---|
| Public web app | Read gear positions and available battery, model and firmware data. **No setting changes.** |
| [Local Chrome setup on Mac](tools/README.md#local-chrome-setup-on-macos) | Check login, request settings, identify paddles or run the experimental Left X trial. |
| Demo bike | Search buttons, manage profiles, try pairing, naming, multi-shift and adjustments. Edits expire when you leave. |
| Local files | Compare readings, save partial backups, rehearse a change on a copy and keep gear use and fault records. |

Install the web app to use it offline. The [Cyclist checklist](spec/cyclist.md) tracks feature coverage.
The Android app is a preview with no Bluetooth or internet access. See the [release review](docs/release.md).

[Button tools](tools/README.md#change-a-button-through-cyclist) can check and apply one paddle assignment
through Cyclist on a Pixel. The [Mac tool](tools/README.md#change-a-button-directly-on-macos) requires
a verified exchange in each direction. **Only the left X change to Front Shift Next and back has been
tested on the bike.** Both tools require a backup and a stationary bike on a stand.

## Connect a bike

1. Keep the bike stationary and disconnect E-TUBE.
2. Select **Connect your bike** and choose your own bike. The browser handles Bluetooth permissions.
3. Disconnect and confirm normal shifting before riding.

[Chrome on macOS and the Python adapter](spec/access.md) read gears and battery data on an RD-R7150.
Shifter levels can be intermittent. The [mode and gearing labels](spec/settings.md) are provisional.
Without [Web Bluetooth](https://caniuse.com/web-bluetooth), use the demo
or local files. The website never asks for a passkey.

The live view counts visits to each reported 2×12 gear and lists recent system battery readings
and packet warnings. These reset on disconnect. Use **Gear use and fault history** to open a
[local Cyclist screenshot import](tools/README.md#import-gear-use-on-macos) or record fault codes manually.

## Check firmware offline

[Plan or verify an update](tools/README.md#review-firmware-locally) with a local backup
and an optional Cyclist APK inventory. [Inspect local .dat files](tools/README.md#find-a-downloaded-image)
or rehearse in memory. For USB, check whether the browser sees an SM-PCE02 adapter and
compare the offer in Professional. After an update in E-TUBE, compare the new version
and the other 22 visible fields. Ritzel cannot install or recover firmware. Updating either
lever disables the existing 4.3.0 button write profile.

Choose **Check firmware without connecting**. Enter the component versions from E-TUBE.
Ritzel compares them with a [dated list](spec/cyclist.md#offline-firmware-list). The Bluetooth LE
version reported by the test bike is separate from the derailleur version.

For missing ST-R7170 versions, load both levers on Cyclist’s Switch screen and return to Update.
Shimano describes [wired updates for the levers](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html).
Use Shimano’s app for updates and recovery.

## Back up Cyclist readings

1. Use the [Android screen reader](tools/README.md#read-cyclist-screens) in two separate Cyclist
   sessions on the same bike. Disconnect between sessions.
2. Choose **Back up or compare Cyclist readings** on the start screen. Open both JSON files.
   If all 23 fields match, **Save partial backup** downloads both readings in one file.
3. Reopen the backup to rehearse a change on a copy. The reference backup has 18 settings,
   including gearing, S1/S2, paddles, multi-shift, wireless mode and single-step adjustments.
4. To check a change, open the backup with a newer Cyclist reading. Add a second, later
   reading to check a restore. Ritzel orders the files by capture time and compares all 23 fields.

After an interrupted paddle change, reconnect in Cyclist and capture all 23 fields before
making another change. Open that reading with the original backup. On the [tested setup](spec/backup.md#wireless-buttons),
Ritzel shows the original Cyclist choice when a single paddle differs. Both files need capture times.

To review a paddle change, add a [Mac live reading](tools/README.md#run-one-check) captured
between the two Cyclist readings. If the backup already contains both, open it with just the live file.
The review needs UTC capture times.

The optional [Mac settings check](tools/README.md#run-one-check) saves a separate reading.
Open one or two with a backup to compare gearing, multi-shift interval, adjustments and wireless
mode. Two files also show which setup readings agree across sessions.

The experimental [rear derailleur reader](tools/README.md#run-one-check) requests eight
specific values, including both multi-shift limits and a gear-position rule per chainring.
The web app compares its files separately. Only simulations have exercised these requests.

For an operation-specific file, select the original timestamped backup and two later, independent
rear or paddle readings together. Save an agreeing group, then reopen it with a newer reading
from the same source. Only the listed fields are compared. These files cannot authorize writes.

Two command-line checkers work on recorded samples only. One [reviews a settings trial](tools/README.md#review-a-settings-trial-offline)
from change to undo. The other [compares front derailleur recordings](tools/README.md#compare-front-recordings)
with a Cyclist backup. Neither connects to a bike.

Files stay local and contain no bike identifier. Check that they belong to the same bike.
A [partial backup](spec/backup.md) cannot restore the entire bike. Live taps alone cannot verify
a saved setting. See the [trial results and limits](spec/backup.md#native-left-x-trial).

## Build and test the library

Use CMake 3.21 or newer and a C++23 compiler and standard library with `std::expected`.

```sh
cmake -S di2 -B build/native -DCMAKE_BUILD_TYPE=Release
cmake --build build/native
ctest --test-dir build/native --output-on-failure
```

Other CMake projects can use `add_subdirectory(di2)`, link `di2::di2` and include `<di2/telemetry.hpp>`.
The library has no Android, Bluetooth or third-party dependencies.

### Build the WebAssembly package

With Emscripten and Node.js on the path (tested with Emscripten 3.1.73 and Node.js 24), run

```sh
emcmake cmake -S di2 -B build/wasm -DCMAKE_BUILD_TYPE=MinSizeRel -DDI2_WASM=ON \
  -DCMAKE_EXE_LINKER_FLAGS=-sDYNAMIC_EXECUTION=0
cmake --build build/wasm
ctest --test-dir build/wasm --output-on-failure
(cd build/wasm/wasm/dist && npm pack --ignore-scripts)
```

The [binding guide](di2/README.md) covers the simulator, TypeScript, Kotlin, Swift and Python APIs.
Run `swift test` at the repository root on macOS with Xcode 16 or newer.

### Try the Python package

From the repository root in a Python 3.11+ virtual environment, run

```sh
python -m pip install ./di2
python -c 'from ritzel_di2 import Session; print(Session().simulate().rear)'
```

Run `python -m pip install './di2[ble]'` for the [optional Bluetooth adapter](di2/python/README.md).
Run `python -m unittest discover -s di2/python/tests` to test with simulated devices.

## Build the web app

Build the [WebAssembly package](#build-the-webassembly-package) first. Its linker flag disables dynamic
execution to meet the site’s content security policy. Use a dedicated output directory.

```sh
node --test website/app/views.test.mjs website/protocol/data.test.mjs
python3 -m unittest discover -s website
python3 website/build.py build/wasm/wasm/dist build/site/ritzel
python3 -m http.server --bind 127.0.0.1 -d build/site
```

Open <http://127.0.0.1:8000/ritzel/>. After changing a screen, regenerate the [design](design/ritzel.html) with `node design/build.mjs`.

## Build the Android app

Use a JDK 17 or later (Android Studio's), the Android SDK, NDK 28.2.13676358, and CMake and Ninja on the path.
The build produces a separate Di2 Android library. The app does not yet use it.

```sh
cd android
./gradlew build spotlessCheck
```

## Layout

| Path | What |
|---|---|
| [`di2/`](di2/) | The C++23 library with decoders, a simulated bike and packages for JavaScript, Kotlin, Swift and Python |
| [`android/`](android/) | The Android app |
| [`tools/`](tools/) | Local Mac and Cyclist tools, offline checkers and the Chrome setup extension |
| [`spec/`](spec/) | What is known of the bike, and where it comes from. Start with the [protocol](spec/protocol.md) |
| [`docs/`](docs/implementation.md) | How the code works, and the [release review](docs/release.md) |
| [`website/`](website/) | The website, which is also the web app |
| [`design/`](design/) | The design, as one HTML page |

To ride with the gears on screen and in the recording, see [Kinora](https://github.com/andiwand/kinora).

## Licence

[MIT](LICENSE). The website's font, Archivo, is under the [SIL Open Font License](website/font/OFL.txt).

Not made or approved by Shimano. Shimano, Di2 and E-TUBE are its trademarks.
