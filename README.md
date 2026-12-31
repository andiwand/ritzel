# Ritzel

**Set up the electronic shifting of your own bike.** Without an account, and without the internet.

Ritzel is meant to become an open-source Android app for Shimano Di2 with wireless shifters: see the battery and the
components, choose what each button does, set the shift modes, and keep a backup of all of it.

The Android app still has an empty start page. The standalone [C++23 library](di2/) decodes
[battery and gear readings](spec/telemetry.md) in tests. Real-bike checks are pending. See the [plan](PLAN.md).

*Ritzel* is German for a cog. The name is provisional.

## Build and test the library

Use CMake 3.21 or newer and a C++23 compiler and standard library with `std::expected`.

```sh
cmake -S di2 -B build/native -DCMAKE_BUILD_TYPE=Release
cmake --build build/native
ctest --test-dir build/native --output-on-failure
```

Other CMake projects can use `add_subdirectory(di2)`, link `di2::di2` and include `<di2/telemetry.hpp>`.
The library has no Android, Bluetooth or third-party dependencies.

### Run the same tests as WebAssembly

With Emscripten and Node.js on the path (tested with Emscripten 3.1.73 and Node.js 24), run

```sh
emcmake cmake -S di2 -B build/wasm -DCMAKE_BUILD_TYPE=Release
cmake --build build/wasm
ctest --test-dir build/wasm --output-on-failure
```

This checks the C++ decoders in Node.js. Browser Bluetooth and a JavaScript API are still planned.

## Build the Android app

Use a JDK 17 or later (Android Studio's) and the Android SDK. The app and library currently build independently.

```sh
cd android
./gradlew build
```

Not made or approved by Shimano. Shimano, Di2 and E-TUBE are its trademarks. MIT licence.
