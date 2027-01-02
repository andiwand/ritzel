# AGENTS.md

Orientation for agents: what this is, the rules, the layout and the conventions. The plan is in [`PLAN.md`](PLAN.md).

## What this is

Ritzel sets up the electronic shifting of one's own bike, a Shimano Di2 with wireless shifters. It is a tool one opens a
few times a year. Kinora (`~/code/kinora`) is its neighbour: it shows and records the gears while riding and only reads.
Neither needs the other.

The web app comes first and should do everything if browsers allow it. Android and iOS apps may follow.

## Rules

- **The bike must always shift.** Nothing is written that isn't understood, and nothing without a backup of the value before.
- **Reading comes first.** Before implementing a write, verify a backup on the real bike for every value that
  write can affect, including settings written together. Follow [step 2b](PLAN.md#2b-back-up-the-affected-settings).
  If the scope is unknown or any affected value cannot be restored, keep that operation read-only.
- **One change at a time.** After writing, read it back and show both. When they differ, say so and offer the old value.
- **Only one's own bike.** The user connects by choice and with the passkey of the bike. Ritzel never tries to get around it.
- **Never while riding.** Changes are made on a standing bike, and the app says so.
- **No firmware**, until the plan decides otherwise.
- **No account, no backend, no telemetry.** The web app loads from its own site, bundles all assets and sends nothing.
  The Android app has no internet permission.
- **Serial numbers and passkeys are private.** They stay out of logs one shares, and out of the repository. `/data/` is ignored
  for local captures.
- **Say what is known.** Everything in `spec/` is marked as measured on a real bike, taken from a source, or a guess.
- **Our own implementation.** Write down facts and where they come from. Don't copy code whose licence doesn't allow it.

## Layout

| Path | What |
|---|---|
| `di2/` | Portable C++23 library. Protocol and validation, without platform Bluetooth or UI code. |
| `android/core/` | Plain Kotlin models and app logic. Tested on the JVM. Package `at.stefl.ritzel.core`. |
| `android/app/` | The app: Bluetooth, files and the screens, Compose with Material 3. Package `at.stefl.ritzel`. |
| `website/` | The website and web app in one page, for GitHub Pages: plain HTML, CSS and JavaScript. `build.py` adds the library and the offline files. `icon.svg` is the logo; `ic_cog.xml` in the Android app has the same shape. |
| `website/app/` | The app. `views.js` turns state into HTML, `main.js` holds the state and the bike. Settings only change on the demo bike. |
| `website/protocol.html` | The interactive protocol guide. Its content is in `website/protocol/data.js`. Keep it in step with `spec/protocol.md`. |
| `tools/` | Local owner tools for the Mac and Cyclist, and offline checkers. The only code that can change a real bike. Tests are in `di2/python/tests/`. |
| `tools/extension/` | The optional Chrome setup tab. It reaches the Mac tools through `browser_host.py`. Keep it out of the public site. |
| `docs/` | How the code works, and the release review. |
| `design/` | The design. Follow it. `node design/build.mjs` draws `ritzel.html` from `views.js`; run it after changing a screen. |
| `spec/` | What is known of the bike. Change the spec and the code together. |

## Development

- The JDK of Android Studio (`JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`), `ANDROID_HOME`,
  NDK 28.2.13676358, CMake and Ninja. See the [binding guide](di2/README.md) for the other toolchains.
- `cmake -S di2 -B build/native && cmake --build build/native && ctest --test-dir build/native --output-on-failure` tests the library.
- `cd android && ./gradlew build spotlessCheck` builds, tests and lints Android. `./gradlew spotlessApply` formats.
- `node --test website/app/views.test.mjs` tests the screens of the web app, and `node --test website/protocol/data.test.mjs` the protocol guide. The [README](README.md#build-the-web-app) says how to run it.
- Install on an emulator only, real devices when the user asks. Bluetooth can't be judged on an emulator: say so.

## Conventions

- Push only when asked.
- In C++, always qualify standard library names with `std::`, including `std::uint8_t` and `std::size_t`. Use clang-format.
- Keep PLAN.md current and short.
- Commit messages follow Conventional Commits with the part as scope: `feat(app): …`, `feat(core): …`, `docs: …`, `ci: …`.
- A change a user notices gets a line under `## Unreleased` in `CHANGELOG.md`, in the same commit.
