# The bike

What is known of the bike Ritzel is made for. Each line says where it comes from: **measured** on the real bike, from a
**source**, or a **guess**.

| What | Value | From |
|---|---|---|
| Bike | Cube Attain C:62 | source: the owner |
| Shifting | Shimano 105 Di2 2×12 | source: [Shimano RD-R7150 specifications](https://bike.shimano.com/en-UK/products/components/pdp.P-RD-R7150.html) |

## Components and firmware

**Measured** on the connected bike in the E-TUBE Update screenshot received on 2026-12-31.

| Component | Model | Firmware shown |
|---|---|---|
| Rear derailleur | RD-R7150 | 4.3.1 → 4.4.0, Bluetooth LE 4.1.0.0 |
| Front derailleur | FD-R7150 | 4.2.0 |
| Left shifter | ST-R7170-L | 4.3.0 |
| Right shifter | ST-R7170-R | 4.3.0 |
| Battery | BT-DN300 | 4.2.0 |

The RD-R7150 row shows 26% progress and Disconnect is disabled. The final installed version is unknown.
Check the Update tab again after completion. No bike battery level is established by this screen.

## Settings seen on the bike

**Measured** in the owner's two connected E-TUBE PROJECT Cyclist screenshots received on 2026-12-31,
before the Update screenshot. Recheck these values against the final firmware.
These are the values displayed on the Customize overview. The detailed settings still need checking.

| Setting | Displayed value |
|---|---|
| Chainrings | 50 and 34 teeth |
| S1 | Semi-Synchronized Shift |
| S2 | Synchronized shift |
| Multi shift | On |
| Wireless settings | ANT/Bluetooth LE |

The overview does not identify the active mode, shift points, button assignments, multi-shift interval
or limit, or derailleur adjustment values. The phone's status bar gives no reading of the bike battery.

**Measured** on the connected Maintenance screen received on 2026-12-31. The front adjustment was `0`
and the rear adjustment was `-2`. Both shifter indicators were green. The battery gauge displayed three
green bars without a percentage. These observations do not establish the final firmware or a complete backup.

## Kinora

No Kinora results have been recorded for this bike. Kinora's tests cover two chainrings, but which number
means the large chainring here remains a guess.

## Check the bike

Step 0 is a manual check on a stationary bike. Keep screenshots private, for example in the ignored
`data/step-0/` directory. Leave passkeys, serial numbers, Bluetooth addresses and device names out of the report.

1. If an update is running, keep E-TUBE in the foreground and wait for it to finish before continuing
   ([source: Shimano's firmware instructions](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=33)).
   Record the installed rear derailleur and Bluetooth LE versions on the Update tab.
2. Save screenshots of every setting, including the individual button assignments, shift modes and their maps,
   multi-shift, speed and adjustment values where visible. Leave all settings and firmware unchanged.
3. Disconnect in E-TUBE before opening Kinora. Check that normal shifting returns. Stop if it doesn't.
4. In Kinora, open **Settings → Devices → Electronic shifting** and choose your own bike. Record the battery
   and what appears before the first shift after connecting. A message asking for a shift counts as a result.
5. With the bike secured for stationary shifting, record the displayed gear on each chainring and after a rear
   shift. Note the actual chainring alongside each reading. If a reading is missing, record what appeared instead.
6. Close the connection and check normal shifting before riding. If anything failed, record where it stopped.

**Sources.** Shimano's [E-TUBE FAQ](https://bike.shimano.com/en-NA/support-and-service/faq/EPC0A.html)
describes loss of normal operation while connected to E-TUBE and how to disconnect. Kinora's
`spec/shifting.md`, `ShiftingTest.kt`, `SettingsScreen.kt` and `Format.kt` describe the assumptions and display.
Kinora shows front then rear, for example `2-7`, or just `7` when the front is unknown. These are display
examples, not measurements.
