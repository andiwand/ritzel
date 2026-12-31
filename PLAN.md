# Plan

## Goal

Everything one needs to set up one's own Di2, in a web app without an account or a backend:
battery and components, button functions, shift modes, multi-shift, shift speed, fine adjustment, backup and restore.
The web app comes first and should do all of it if browsers allow. Android and iOS apps may follow.

Keep Shimano's app for recovery and all firmware updates. Firmware updates are out of scope for Ritzel.

## Foundation

- Android scaffolding, tests, CI and an empty start page
- [C++23 library and simulator](di2/) with [read-only decoders](spec/telemetry.md) tested on synthetic data
- Local packages for Kotlin/JNI, Swift, TypeScript/WebAssembly and [Python](di2/python/README.md)
- Five-component demo and read-only [browser and Python adapters](spec/access.md), tested with simulated devices
- [Website and installable web app](website/) in one, after the [design](design/ritzel.html). Settings only on the demo bike
- Keep protocol logic in C++. Each platform handles Bluetooth permissions, device choice, pairing and connections.
  Kinora stays independent until the library has proved itself on the bike.

## Steps

Each step ends with something that works on the real bike. The next one begins only then.

### 0. Look at the bike (current, by hand)

- [Recorded from E-TUBE](spec/bike.md) – five components, the Customize overview and both adjustment values
- Confirm the RD-R7150 firmware after the update. Recheck the overview and privately save each setting's detail page
- Disconnect E-TUBE, then [check the gears in Kinora](spec/bike.md#check-the-bike)

**Done when** the model and firmware are recorded, screenshots are saved privately and the Kinora result is known,
even if it failed to connect. Check that the bike shifts normally again.

### 1. Connect and show what is there

- Try the web app on the real bike. So far it has only met the simulator and a fake Bluetooth device
- Check [browser access](spec/access.md) on the bike, including discovery, pairing and reconnecting
- Find the bike, connect, reconnect, and say plainly what is wrong when it doesn't work
- Battery, gear, model and firmware, as far as the bike tells them freely
- Test each screen with the simulator, including disconnects and missing data

**Done when** the start page shows the real bike and its battery, reconnects after sleep and lets go on disconnect.

### 2a. Can we read one setting?

- With the bike stationary and the owner's passkey, read one button assignment and compare it with step 0
- Keep setup separate from listening for gears. Never reconnect to setup automatically

**Done when** the assignment matches and normal shifting returns after disconnect, loss of Bluetooth and app exit.
**If it doesn't work:** Ritzel stays an app that shows battery and components, or ends here. Kinora loses nothing.

### 2b. Read all settings and back them up

- Compare every setting with step 0. Mark missing or unknown values and block changes
- Save one readable local file with model, firmware and date. Leave out passkeys and serial numbers

**Done when** two independent reads, saved and reopened, match the screenshots and each other for every setting.
Compare model and firmware too. Ignore timestamps and live readings. No code to change settings until this works on the bike.

### 3. Buttons

- What each button does, first one button that is easy to notice and to put back
- Save the current value, change one setting, read it back and show both. Offer undo and restore from the backup
- If interrupted, read the actual value before doing anything else. Never retry a write automatically

**Done when** a button was changed and restored, and Shimano's app shows the same.

### 4. Shift modes

- Synchronized and semi-synchronized shifting, with the points where the front changes
- Multi-shift and shift speed

### 5. Fine adjustment

- The position of the rear derailleur in its small steps, with the value before always in view
- Late, because a wrong value makes the bike shift badly

## Risks

| Risk | What we do |
|---|---|
| The settings can't be read | Step 2 finds out before much is built |
| The browser can't reach something | Steps 1 and 2a find out. That part would need an Android or iOS app |
| A wrong value | Backup first, one change at a time, read back, undo |
| A new firmware changes something | Write only to a firmware that was tried; else only read |
| Shimano's warranty or terms | Unknown. To be looked at before step 3 |
| Another app holds the connection | Ask to disconnect it before trying again |
| Setup can prevent shifting | [Disconnect explicitly](spec/bike.md#check-the-bike) and check normal operation before riding |

## Open questions

- Which settings matter most, to order steps 3 and 4
- Does the name stay? `at.stefl.ritzel` can't change any more once the app is on Google Play
- Only for oneself, or for others too? For others it needs more bikes to test on, and a look at the terms of Shimano
- Which bikes? First only the RD-R7150 of [our bike](spec/bike.md). Other Di2 with wireless shifters may work alike, but
  each needs someone to try it before Ritzel writes to it. Other makes are undecided. Until then, name, logo and app stay
  free of any make, and what belongs to Shimano stays in `di2/`

## Bindings and other platforms

Follow [Almucantar](https://github.com/andiwand/almucantar#repository-layout) for packaging. Keep each binding
beside the library and test it with the same sample readings. Apps own their Bluetooth connections.

- Web first, with a simulator and local backup viewer. Bundle all assets, keep files on the device and run without a
  backend. Offer Web Bluetooth only where supported, in a secure context, after explicit device choice.
  That is Chrome and Edge on Android, Windows and macOS, [not Safari, Firefox or iOS](https://caniuse.com/web-bluetooth)
- Android perhaps later, with the Kotlin package. The scaffold stays
- iOS perhaps later, with CoreBluetooth and the Swift package. Common iPhone browsers have no Web Bluetooth
- Verify readings on the RD-R7150 before reusing them in Kinora
