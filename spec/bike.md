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

**Measured on 2027-01-01.** The connected Cyclist Update tab confirmed RD-R7150 **4.4.0**.
The other four component versions were unchanged. The separate [Bluetooth reading](access.md)
was `4.1.0.0`.

## Settings seen on the bike

**Measured** in the owner's two connected E-TUBE PROJECT Cyclist screenshots received on 2026-12-31,
before the Update screenshot. The [later profile check](#shift-profiles-and-maintenance)
confirmed the drivetrain settings.

| Setting | Displayed value |
|---|---|
| Chainrings | 50 and 34 teeth |
| S1 | Semi-Synchronized Shift |
| S2 | Synchronized shift |
| Multi shift | On |
| Wireless settings | ANT/Bluetooth LE |

The overview does not identify the active mode, shift points, button assignments, multi-shift interval
or limit, or derailleur adjustment values. The phone's status bar gives no reading of the bike battery.

**Measured on 2027-01-01.** The connected Cyclist Switch page showed both X/Y assignments on each
ST-R7170 lever. The [live codes](telemetry.md#wireless-switch-reports) matched the four functions.
Cyclist’s diagram defines X and Y. We did not independently verify which physical paddle is X.

**Measured** on the connected Maintenance screen received on 2026-12-31. The front adjustment was `0`
and the rear adjustment was `-2`. Both shifter indicators were green. The battery gauge displayed three
green bars without a percentage. These observations do not establish the final firmware or a complete backup.

### Shift profiles and maintenance

**Measured on 2027-01-01.** The connected Cyclist screens showed these settings after the
rear derailleur update. The tooth counts are the selected configuration. The installed parts
have not been checked by hand.

| Setting | Cyclist reading |
|---|---|
| Chainrings and cassette | 50/34 and 11–34 |
| S1 · Semi-Synchronized | Front up compensates two rear gears down. Front down compensates two rear gears up |
| S2 · Synchronized | Up from 34 × 17 to 50 × 21. Down from 50 × 30 to 34 × 24 |
| S1 and S2 intervals | Normal on both profile cards |
| Multi-shift | On, Normal interval, no limit |
| Adjustment | Front 0, rear −2 |

The shift screen also offered 52/36 and 46/36 chainrings, an 11–36 cassette and hold limits
of two or three gears. No changes were applied. The active mode remains unknown.

**Measured.** The Gear usage rate screen showed 84% TOP and 16% LOW. With both selected, it
listed all twelve rear gears. We saved the readings privately and left the counters intact.
While opening this screen, a tap reached the front adjustment workflow. We canceled and
rechecked both offsets. They were unchanged.

### Local comparison

**Measured on 2027-01-01.** A second check in English Cyclist 5.4.8 on the Pixel showed all five
models. Update marked the rear derailleur 4.4.0, front derailleur 4.2.0 and battery 4.2.0 as latest.
It showed a dash for both levers. The earlier 4.3.0 readings remain separate. Cyclist reported
no available updates during this check. That notice cannot establish the installed lever versions.

**Measured.** Replaying the filtered Android screen data through the [reader](../tools/cyclist.py)
and comparing with the earlier Cyclist notes gave 14 matches. These covered three versions,
two tooth selections, four S1/S2 preview values, three multi-shift fields and two adjustments.
Both lever versions, four button assignments and wireless mode were missing from the second record.

**Measured.** In another session, the owner pressed a paddle on each lever when prompted by
Cyclist. Switch showed all four assignments with Apply disabled. The upper and lower rows matched
X and Y in the diagram. On returning to Update, both levers showed 4.3.0. Cyclist still reported
no available updates. The Customize overview repeated the four functions and showed ANT/Bluetooth LE.
Replaying all seven filtered screens from this session produced 21 matches against the earlier notes.
Both profile screens also showed Normal in the [interval fields](cyclist.md#shift-intervals).
With those two fields included, Chromium and WebKit reopened and compared 23 matching values.

**Measured.** After disconnecting and reconnecting, Cyclist requested both lever presses again.
A fresh capture from all seven screens matched the earlier session on all 23 fields. Chromium and
WebKit saved and reopened the [partial backup](backup.md) from these two captures without using
the notes. Cyclist returned to the bike list. No settings or firmware changed during these reads.

**Measured on 2027-01-01.** In two [Cyclist trials](backup.md#wireless-buttons), left X
changed to Front Shift Next and back. The Mac confirmed the remap in the second trial.
The final read in each trial matched all 23 backup fields.

## Kinora

**Measured on 2027-01-01.** Kinora 0.1.0 on the Pixel connected to the saved bike and showed
50% and 1-4 before the first shift. The rear changed to 5 and back to 4. No shifter levels
appeared during this check. After a Cyclist Maintenance status check and disconnect, Kinora
showed 50%, 1-4 and good batteries on both levers. The owner tentatively confirmed 1-4.
The owner operated the front control up and down without physically moving the chain.
The sampled screen stayed at 1-4.

**Measured on 2027-01-01.** After another clean Cyclist disconnect, Kinora showed
1-4 → 2-4 → 2-7 → 1-7. The owner saw the chain move from small to large and back to small.
Both lever batteries stayed good and the system battery read 50%. The owner tentatively
identified rear 1 as the largest sprocket. These samples did not include rear 1.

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

## Maintenance history

**Measured offline.** The [Mac importer](../tools/maintenance.py) matched both front percentages
and all twelve rear percentages on the saved English Cyclist 5.4.8 screen with both rings selected.
It reads rounded totals per rear gear. It cannot recover the per-ring split from those totals.

**Source.** Cyclist’s `GearUsageRateLoader` calls `EtubeDataLinksMemoryData`. Its normal
`getUsageHistory` request uses `33 04` with four parameters including a sequence number and
transfer mode. `requestFailureHistoryData` uses `32 CC` with one parameter. The app expects one
extra reply byte beyond the requested failure data length.

**Unknown.** No populated device history response has been verified for this pairing.
A browser gear visit counts the initial reported position or a change during one connection.
Packet warnings and manually entered Cyclist faults are separate.
