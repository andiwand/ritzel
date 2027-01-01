# Di2 library

The [C++23 decoders](include/di2/telemetry.hpp) and [C session interface](include/di2/session.h) need no
device, network or platform SDK. The Kotlin, Swift, Python and JavaScript packages use the same session code.
The [protocol notes](../spec/telemetry.md) distinguish source material from guesses. The session API
is read-only. The separate [switch trial](include/di2/switch_trial.hpp) builds and checks messages
for the [Mac tool](../tools/README.md#change-a-button-directly-on-macos).

## Try a simulated bike

| Consumer | Use in a local build | Obtain a sample |
|---|---|---|
| Android | Add `implementation(project(":di2"))` in the consuming module. Import `at.stefl.ritzel.di2.*` | `Session().simulate(Scenario.RIDE)` |
| Swift | Add the repository root as a local Swift package and import `RitzelDi2` | `var s = Session()`, then `s.simulate(.ride)` and read `s.snapshot` |
| Browser or Node | Install the [npm archive](wasm/README.md) or serve its unpacked files together | `const s = (await createDi2()).session()`, then `s.simulate("ride")`. Call `s.close()` when done |
| Python | [Install](python/README.md) with `python -m pip install ./di2` | `from ritzel_di2 import Session`, then `Session().simulate()` |

Scenarios use camel case in JavaScript and Swift, and uppercase with underscores in Kotlin.
Always label a snapshot with `simulated == true` as a demo, even in a disconnected or error state.

| Scenario | Expected display |
|---|---|
| `ride` | Connected, 86%, rear 7 of 12, model RD-R7150, five components |
| `lowBattery` | 12% |
| `missing` | Connected, no readings |
| `disconnected` | Idle, previous readings cleared |
| `failure` | Connection failed |
| `wrongDevice` | Unsupported peripheral |
| `badPacket` | Invalid length, last good gear retained |

The [demo profile](../spec/telemetry.md#simulator) is available as `demoProfile` in JavaScript,
`demo_profile` in Python, and JSON in Kotlin (`demoProfileJson`) and Swift (`demoProfileJSON`).
Only populated demos include it. Its example settings must never be treated as a backup.

## Transport contract

The [web adapter and simulator](wasm/README.md) and [optional Bleak adapter](python/README.md) implement
read-only connections outside the core. See [the protocol review](../spec/access.md) for what remains unknown.

The session processes events synchronously. These functions never open Bluetooth or retry a connection.
Give each connection attempt a separate instance. Call from one serial queue and ignore callbacks for old attempts.

1. After an explicit device choice, signal `connect()`. On discovery, check for the gear characteristic.
   Signal `ready()` when present, `unsupported()` when absent or `failed()` on connection failure.
2. Use the UUIDs exposed by Kotlin and Swift `Reading` or JavaScript `di2.uuid(reading)`.
   Supply gear notifications and any readable battery, model and firmware values with `receive`.
   Pass only the characteristic value bytes. Mark initial reads so they cannot replace newer
   notifications. Use `initial=True` in Python, `initial = true` in Kotlin, `initial: true` in Swift
   or the third argument `true` in JavaScript.
   Keep pairing and device identifiers within the platform.
3. Render the snapshot. Missing readings are null or nil. Zero is a valid battery percentage.
   On the [tested 2×12](../spec/bike.md#kinora), `unverifiedFront` reports 1 for small and 2 for large.
   A bad packet retains the last valid value and reports a problem until the next successful event.
4. Release the platform connection and signal `disconnect()` to clear readings. A new `connect()`
   also clears state. A simulator and a real connection should never share an active session.

## Verification

See the [build instructions](../README.md#build-and-test-the-library). Use `swift test` at the repository root
or `./gradlew :di2:build` from `android/` for the individual packages. The JVM tests load the host JNI library.
The Android archive contains four NDK builds and lives in `di2/android/build/outputs/aar/di2-release.aar`.

For a local fuzz run, use Clang with libFuzzer, AddressSanitizer and UndefinedBehaviorSanitizer.
On macOS, Homebrew LLVM includes libFuzzer.

```sh
CXX=clang++ cmake -S di2 -B build/fuzz -DDI2_FUZZ=ON -DBUILD_TESTING=OFF \
  -DCMAKE_CXX_FLAGS="-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer"
cmake --build build/fuzz
build/fuzz/fuzz -runs=20000 -max_len=128
```

CI builds local artifacts only. The npm name and version are provisional. No package registry or release
credentials are needed.
