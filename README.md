<img src="website/icon.svg" width="96" height="96" alt="">

# Ritzel

**Set up the electronic shifting of your own bike.** In the browser, without an account.

[Website](https://andiwand.github.io/ritzel/) · [Plan](PLAN.md) · [Changelog](CHANGELOG.md)

Ritzel is meant to become an open-source web app for electronic shifting, starting with Shimano Di2:

- **Battery and components** and the firmware they run
- **Buttons:** what each one does
- **Shift modes:** synchronized, semi-synchronized, multi-shift and shift speed
- **Fine adjustment** of the rear derailleur
- **Backup and restore** of every setting, in one readable file

*Ritzel* is German for a cog. The name is provisional.

## Where it is

**Young, and not tried on a real bike yet.** The [web app](https://andiwand.github.io/ritzel/) connects over Web Bluetooth
and shows gear, battery, model and firmware. A demo bike shows every screen, settings included. The app can be installed
and works offline. It can't read or change the settings of a real bike. The Android app has an empty start page. The
[C++23 library](di2/) decodes [battery and gear readings](spec/telemetry.md) in tests with made-up data. It comes with a
simulated bike, and with packages for JavaScript, Kotlin, Swift and Python. Checks on a real bike are pending, and whether
the settings can be read at all is still to be found out. The [plan](PLAN.md) has the steps.

## Where it will run

| Where | State |
|---|---|
| Web app, in Chrome or Edge on Android, Windows and macOS | First. The aim is that it can do everything |
| Android app | Perhaps later. An empty start page exists |
| iOS app | Perhaps later. Browsers on the iPhone don't offer Web Bluetooth |

Safari and Firefox [don't support Web Bluetooth](https://caniuse.com/web-bluetooth). Whether a browser can reach
everything on the bike is still to be tried.

## Which bikes

| Bike | State |
|---|---|
| Shimano 105 Di2 2×12, wireless shifters, RD-R7150 | The first, and the [bike Ritzel is built on](spec/bike.md) |
| Other Shimano Di2 with wireless shifters | May work alike. Untried |
| Other makes | Undecided |

## What it holds to

- **The bike must always shift.** A backup comes before any change. One change at a time, read back and shown
- **Only your own bike,** with its passkey, and never while riding
- **No account, no tracking.** What is read from the bike stays on the device. The Android app has no internet permission
- **No firmware updates.** Keep Shimano's app for those and for recovery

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

The website and the app are one page, in plain HTML, CSS and JavaScript. Link the library without `eval`, which the page
forbids, then put both together:

```sh
emcmake cmake -S di2 -B build/wasm -DCMAKE_BUILD_TYPE=MinSizeRel -DDI2_WASM=ON -DCMAKE_EXE_LINKER_FLAGS=-sDYNAMIC_EXECUTION=0
cmake --build build/wasm
node --test website/app/views.test.mjs
python3 website/build.py build/wasm/wasm/dist build/site/ritzel
python3 -m http.server -d build/site
```

Open <http://localhost:8000/ritzel/>. The [design](design/ritzel.html) is drawn from the same screens: `node design/build.mjs`.

## Build the Android app

Use a JDK 17 or later (Android Studio's), the Android SDK, NDK 28.2.13676358, and CMake and Ninja on the path.
The build produces a separate Di2 Android library. The app does not yet use it.

```sh
cd android
./gradlew build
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
