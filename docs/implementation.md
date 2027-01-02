# How Ritzel is built

For contributors. The [protocol reference](../spec/protocol.md) covers the bike. This page covers the code.

## Overview

```
 Shimano Di2                          local files
      │ Bluetooth                          │
      ▼                                    ▼
 adapter ── bytes ──▶ C++ session     backup.js, observations.js
 link.js, ble.py         │                 │
      ▲                  │ snapshot        │
      └── one link ◀─────┘                 │
              │                            │
              ▼                            ▼
          main.js ───── state ─────▶ views.js ──▶ HTML
```

| Layer | Files | Knows about |
|---|---|---|
| Decoders | [`telemetry.cpp`](../di2/src/telemetry.cpp), [`settings.cpp`](../di2/src/settings.cpp) | Bytes only. No state except for the tap reader |
| Switch checks | [`switch_trial.cpp`](../di2/src/switch_trial.cpp) | Lever reads and a single X or Y change |
| Session | [`session.cpp`](../di2/src/session.cpp), [`session.h`](../di2/include/di2/session.h) | One connection attempt, last good values, the simulator |
| Bindings | [`wasm/`](../di2/wasm/), [`android/`](../di2/android/), [`apple/`](../di2/apple/), [`python/`](../di2/python/) | Language types. No protocol logic |
| Adapters | [`link.js`](../di2/wasm/link.js), [`ble.py`](../di2/python/ritzel_di2/ble.py) | Web Bluetooth or Bleak. No byte layouts |
| Web app | [`website/app/`](../website/app/) | Screens, demo and files |
| Local tools | [`tools/`](../tools/) | Login, button mode and the Cyclist screen reader |

Dependencies point towards the decoders. The library has no Bluetooth, UI or third-party code, so
every platform runs the same parsing and tests need no device.

## Library

**Session.** `di2_state` is a plain C struct. A binding zero-initializes it for each connection
attempt and passes events to `di2_apply`: connect, ready, a reading, disconnect or a failure.
The session checks the order. A malformed value sets `error` and keeps the last valid reading.

**Reads and notifications race.** An initial read can finish after a newer notification.
`di2_apply_initial` ignores a read if that value is already known. Every binding exposes it as `initial`. Gears and shifter batteries share
`2AC1` but are tracked separately.

**Short packets.** The 3- and 6-byte reports on `2AC1` are expected. They keep the gear and any warning.
Other lengths raise a warning that the next valid report clears.

**Decoders** return `std::expected`. Lengths are exact, and values must be plausible before use.
Unknown function codes pass through unchanged for the caller to label.

**`PaddleReader`** accepts a tap only if press and release agree on the lever and both functions.

**`SwitchTrial`** compares a recorded button exchange with the [model](../spec/backup.md#offline-switch-check).
It computes the expected request and has no way to send it.

## Connections

The web link and Bleak adapter expose readings only. They have no function for commands or setting writes.

- Every attempt owns its session, listeners and timeout. A callback from an old attempt is dropped.
- Bluetooth operations run one after another. Only the gear characteristic is required.
- A lost link clears the readings. Ritzel never reconnects by itself.
- `link.js` opens the chooser inside the click, before any other `await`. Browsers reject it otherwise.
- Errors become fixed labels, because browser and OS messages can contain device names.

The simulator implements the same link interface, so the web app runs the same path for the demo and a bike.

## Web app

[`main.js`](../website/app/main.js) holds one state object. A click changes it and `draw()` renders it with
[`views.js`](../website/app/views.js), which turns state into HTML strings and touches no DOM. Node can test every screen that way.
Scroll position and focus are restored after each draw. [`readings.js`](../website/app/readings.js) filters repeated
notifications first and delays brief length warnings by 500 ms. Its `sessionStats` counts gear visits and keeps the
last five battery levels and packet warnings. They reset when the connection ends.

**Demo changes** live in `state.changes` and disappear on leaving. A live bike has no demo profile,
so the views offer no controls and `ask()` refuses changes. `state.pressed` lists the demo shifters pressed so far.
The Buttons screen waits for both, and a button change waits for a hold, [as Cyclist does](../spec/backup.md#pixel-change-and-restore).
Other settings need no press.

**Files** go through [`observations.js`](../website/app/observations.js), which accepts only listed fields and formats.
[`backup.js`](../website/app/backup.js) requires two matching readings and compares all fields after a change.
It also builds [operation files](../spec/backup.md#operation-files), which keep their source readings so the checks run again on reopening.
[`maintenance.js`](../website/app/maintenance.js) validates gear use and fault records in a separate format.
It never mixes them with settings or packet warnings.

**Security.** The page loads only its own files. Its policy blocks inline scripts and `eval`, which is why the
library is linked with `DYNAMIC_EXECUTION=0`. Text from the bike is escaped.

**Protocol guide.** [`protocol.html`](../website/protocol.html) is separate from the app and never opens Bluetooth.
Its content is in [`data.js`](../website/protocol/data.js). Tests compare its example bytes with the library's model
and check that the spec lists every tag.

## Site build

[`build.py`](../website/build.py) copies a fixed list of assets and the WebAssembly package, writes the file list and a
content hash into the service worker and checks local links. It replaces only a previous build. Add new files to `assets`.

## Local tools

[`check_login.py`](../tools/check_login.py) is the only code here that logs in. It uses a pinned Swift Click checkout for
the login and session commands. That project is GPLv3, so it stays outside Ritzel's packages. Its write guard
allows only the login and the fixed session commands. Lever reads and button changes use separate commands. Each
checks its request against the exact recorded bytes first. [`switches.py`](../tools/switches.py) finishes opening a session before
closing it, even on Ctrl+C, because a half-open session can leave shifting paused.

The experimental [rear reader](../tools/unit_settings.py) checks the installed library’s eight
read requests against a fixed list before setup. It requires the observed setup version and
matches one response at a time. No unit request comes from a file or command-line bytes.
The [layout](../spec/settings.md#rear-unit-reads) comes from Cyclist and still needs a bike check.

**Offline checkers.** [`setting_trial.py`](../tools/setting_trial.py) and [`front_settings.py`](../tools/front_settings.py)
decode recorded samples with the library. They never open Bluetooth.

**Local Chrome setup.** The [unpacked extension](../tools/extension/) has no network access.
Its [host](../tools/browser_host.py) accepts six actions. It runs one isolated worker per session.
A shared lock excludes overlapping browser, Mac and Pixel setup sessions in this checkout. Closing the tab before the send check cancels a
pending change. The worker can finish setup exit independently if Chrome ends the host.
Only fixed prompts and recognized fields go back to Chrome. The passkey stays in the Mac process.
The public website does not load the extension.

## Adding a reading

1. Describe the bytes and their evidence in `spec/`.
2. Add the decoder and its tests, including wrong lengths and values. Extend the fuzzer.
3. Add an event and fields to `session.h`, then update each binding.
4. Subscribe or read in both adapters. Test a missing characteristic and a late initial read.
5. Show it in `views.js`, with an unknown state. Run `node design/build.mjs`.

## Adding a write

The [Pixel command](../tools/buttons.py) checks one edit and taps Apply in Cyclist. Cyclist owns the wireless exchange.
For a direct Bluetooth write, follow [step 2b of the plan](../PLAN.md#2b-back-up-the-affected-settings) first.
The [native Mac command](../tools/native_buttons.py) checks the original backup, reads both levers and
saves the current assignments. It sends one change. A matching exchange triggers fresh reads of both levers.
An uncertain result requires a fresh check in Cyclist. The command never retries.

Build and test commands are in the [README](../README.md#build-and-test-the-library).
