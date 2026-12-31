<img src="website/icon.svg" width="96" height="96" alt="">

# Ritzel

**Set up the electronic shifting of your own bike.** Without an account, and without the internet.

[Website](https://andiwand.github.io/ritzel/) · [Plan](PLAN.md) · [Changelog](CHANGELOG.md)

Ritzel is meant to become an open-source Android app for electronic shifting, starting with Shimano Di2:

- **Battery and components** and the firmware they run
- **Buttons:** what each one does
- **Shift modes:** synchronized, semi-synchronized, multi-shift and shift speed
- **Fine adjustment** of the rear derailleur
- **Backup and restore** of every setting, in one readable file

*Ritzel* is German for a cog. The name is provisional.

## Where it is

**Nothing to use on a bike yet.** The Android app has an empty start page. The standalone [C++23 library](di2/) decodes
[battery and gear readings](spec/telemetry.md) in tests with made-up data. Checks on a real bike are pending, and whether
the settings can be read at all is still to be found out. The [plan](PLAN.md) has the steps.

## Which bikes

| Bike | State |
|---|---|
| Shimano 105 Di2 2×12, wireless shifters, RD-R7150 | The first, and the [bike Ritzel is built on](spec/bike.md) |
| Other Shimano Di2 with wireless shifters | May work alike. Untried |
| Other makes | Undecided |

## What it holds to

- **The bike must always shift.** A backup comes before any change. One change at a time, read back and shown
- **Only your own bike,** with its passkey, and never while riding
- **No account, no tracking.** The app has no internet permission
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

The [binding guide](di2/README.md) covers the simulator, TypeScript, Kotlin and Swift APIs.
Run `swift test` at the repository root on macOS with Xcode 16 or newer.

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
| [`di2/`](di2/) | The C++23 library: protocol and validation |
| [`android/`](android/) | The app |
| [`spec/`](spec/) | What is known of the bike, and where it comes from |
| [`website/`](website/) | The website |

To ride with the gears on screen and in the recording, see [Kinora](https://github.com/andiwand/kinora).

## Licence

[MIT](LICENSE). The website's font, Archivo, is under the [SIL Open Font License](website/font/OFL.txt).

Not made or approved by Shimano. Shimano, Di2 and E-TUBE are its trademarks.
