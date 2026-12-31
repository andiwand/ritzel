# Plan

## Goal

Match [E-TUBE PROJECT Cyclist’s bike functions](spec/cyclist.md) for the RD-R7150 in a browser,
except firmware updates. Keep settings, readings and backups on the device.
Use Shimano's app for firmware updates and recovery.

## Foundation

- [Installable web app](website/) and [design](design/ritzel.html). Settings work only on the demo bike.
- Offline firmware comparison and [Cyclist feature checklist](spec/cyclist.md).
- [C++23 library](di2/) with [read-only decoders](spec/telemetry.md), a five-component simulator
  and packages for JavaScript, Kotlin, Swift and Python.
- [Web Bluetooth and Bleak adapters](spec/access.md) tested with simulated devices.
- Android scaffold. Native apps may follow if browser access is limited.

## Steps

Each step ends with something that works on the real bike. The next one begins only then.

### 0. Look at the bike (current, by hand)

- [Recorded from E-TUBE](spec/bike.md) – five components, the Customize overview and both adjustment values
- Confirm the RD-R7150 firmware after the update. Recheck the overview and privately save each setting's detail page
- Disconnect E-TUBE, then [check the gears in Kinora](spec/bike.md#check-the-bike)

**Done when** the model and firmware are recorded, screenshots are saved privately and the Kinora result is known,
even if it failed to connect. Check that the bike shifts normally again.

### 1. Connect and show what is there

- Check [browser access](spec/access.md) on the bike, including discovery, pairing and reconnecting
- Explain connection failures and how to recover, including when another app holds the connection
- Verify gear, system and shifter batteries, component inventory and version comparisons
- Check access to the bike's error log separately from packet errors
- Test each screen with the simulator, including disconnects and missing data

**Done when** the start page shows the real bike and its battery, reconnects after sleep and lets go on disconnect.

### 2a. Can we read one setting?

- With the bike stationary and the owner's passkey, read one button assignment and compare it with step 0
- Keep setup separate from listening for gears. Never reconnect to setup automatically

**Done when** the assignment matches and normal shifting returns after disconnect, loss of Bluetooth and app exit.
If this fails, keep Ritzel read-only or stop development. Kinora stays independent.

### 2b. Read all settings and back them up

- Compare every setting with step 0. Mark missing or unknown values and block changes
- Save one readable local file with model, firmware and date. Leave out passkeys and serial numbers

**Done when** two independent reads, saved and reopened, match the screenshots and each other for every setting.
Compare model and firmware too. Ignore timestamps and live readings. No code to change settings until this works on the bike.

### 3. Buttons

- Identify each physical switch and verify all available functions
- Start with one button assignment that is easy to verify and restore
- Save the current value, change one setting, read it back and show both. Offer undo and restore from the backup
- If interrupted, read the actual value before doing anything else. Never retry a write automatically

**Done when** a button was changed and restored, and Shimano's app shows the same.

### 4. Shift modes

- Chainrings, cassette, S1/S2 profiles, shift maps, compensation, interval and position control
- Multi-shift and shift speed

### 5. Fine adjustment

- Verify battery and setup requirements. Adjust rear and front one step at a time with the original value visible.

### 6. Wireless and maintenance

- Verify transmission modes, device naming and shifter pairing. Prove recovery before changing connectivity.
- Check every remaining item in the [feature checklist](spec/cyclist.md) against E-TUBE on the bike.

## Before supporting changes

- Check Shimano's terms and warranty before step 3.
- Restrict changes to tested models and firmware. Other combinations stay read-only.
- Decide who will use Ritzel and which settings matter most. Confirm the name and Android package
  before publishing on Google Play.
- Start with the RD-R7150. Other bikes need separate tests. Keep the app and logo brand-neutral
  and Shimano-specific protocol code in `di2/`.

## Platforms

- Web first, including a local backup viewer. Bundle assets locally and offer Bluetooth only in a secure context after the owner chooses a bike.
- Keep protocol logic in C++. Each platform handles permissions, selection, pairing and connections.
- Follow [Almucantar](https://github.com/andiwand/almucantar#repository-layout) for packaging.
  Test each binding with the same samples. Verify readings on the RD-R7150 before reusing them in Kinora.
