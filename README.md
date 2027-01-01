<img src="website/icon.svg" width="96" height="96" alt="">

# Ritzel

**Explore Shimano Di2 shifting in your browser.** No account, backend or tracking.

[Open Ritzel](https://andiwand.github.io/ritzel/) · [Plan](PLAN.md) · [Changelog](CHANGELOG.md)

Try the **demo bike** to test button assignments, S1/S2 shift profiles, multi-shift and derailleur adjustment.
Choose a drivetrain and preview gear changes. The [Cyclist checklist](spec/cyclist.md) tracks remaining gaps.
Changes stay in memory until you leave the demo. Install the web app to use it offline.

**Real bikes are read-only.** Ritzel requests gear positions, battery level, model and firmware over Web Bluetooth.
[Chrome and the Python adapter](spec/access.md) both read gear and battery data from an RD-R7150 on macOS.
Shifter battery levels may be missing on some connections.

## Check firmware offline

Choose **Check firmware without connecting** and enter the component versions shown in E-TUBE.
Ritzel also compares versions reported over Bluetooth. The [dated list](spec/cyclist.md#offline-firmware-list)
covers the rear and front derailleurs, both shifters and battery. If an ST-R7170 version is missing,
load both levers in Cyclist’s Switch screen and return to Update. Shimano describes
[wired updates for the levers](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html).

## Back up Cyclist readings

1. Use the [Android screen reader](tools/README.md#read-cyclist-screens) in two separate Cyclist
   sessions on the same bike. Disconnect between sessions.
2. On the start screen, choose **Back up or compare Cyclist readings**. Open both JSON files.
   If all 23 fields match, **Save partial backup** downloads both readings in one file.
3. Reopen the backup to try one change on a copy. Choose left X, a multi-shift limit or interval,
   an S1 or S2 interval, or a single adjustment step. Undo resets the copy.
4. Open the backup with a fresh Cyclist file to check the result. Add a [live paddle file](tools/README.md#run-one-check)
   from between the two readings to see all four buttons before, during and after a change.
   If the backup already contains both readings, just add the live file. This check needs capture times.

Files stay local. The [backup](spec/backup.md) covers the visible values, including five firmware
versions. It cannot restore the bike. Open one reading to check firmware or compare two readings
to see which values differ or remain unknown.

## Connect a bike

Use Chrome or Edge on Android, Windows or macOS. [Browsers without Web Bluetooth](https://caniuse.com/web-bluetooth)
can run the demo. The Android app currently has only a start screen and no internet permission.

1. With your bike stationary, disconnect E-TUBE.
2. Select **Connect your bike** and choose your own bike in the browser. Readings stay on your device.
3. Disconnect and check that the bike shifts normally before riding.

Ritzel can't read or change saved settings directly over Bluetooth yet. Future changes require the owner's
passkey, a verified backup of all affected settings and a fresh read after each change.
Keep Shimano's app for firmware updates and recovery.
The [Mac tool](tools/README.md#run-one-check) can save four live paddle functions for comparison with a Cyclist
reading or backup. Live readings alone cannot confirm a saved setting.
The website never asks for a passkey.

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
emcmake cmake -S di2 -B build/wasm -DCMAKE_BUILD_TYPE=MinSizeRel -DDI2_WASM=ON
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

The simulator works offline. Install `'./di2[ble]'` for the [optional Bluetooth adapter](di2/python/README.md).

## Build the web app

The site bundles the app, font and library for offline use. The page forbids `eval`, so disable dynamic execution
when linking WebAssembly. Use a dedicated output directory.

```sh
emcmake cmake -S di2 -B build/wasm -DCMAKE_BUILD_TYPE=MinSizeRel -DDI2_WASM=ON -DCMAKE_EXE_LINKER_FLAGS=-sDYNAMIC_EXECUTION=0
cmake --build build/wasm
node --test website/app/views.test.mjs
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
| [`spec/`](spec/) | What is known of the bike, and where it comes from |
| [`website/`](website/) | The website, which is also the web app |
| [`design/`](design/) | The design, as one HTML page |

To ride with the gears on screen and in the recording, see [Kinora](https://github.com/andiwand/kinora).

## Licence

[MIT](LICENSE). The website's font, Archivo, is under the [SIL Open Font License](website/font/OFL.txt).

Not made or approved by Shimano. Shimano, Di2 and E-TUBE are its trademarks.
