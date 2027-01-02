# Plan

Match [E-TUBE PROJECT Cyclist’s bike functions](spec/cyclist.md) on the Shimano 105 Di2 2×12
with RD-R7150. Build for the web first. Keep data local and leave firmware updates to Shimano.

**Current limit.** The web app reads the bike and edits the demo. Separate tools changed
and restored left X on one pairing [directly on macOS](spec/backup.md#native-left-x-trial)
and [through Cyclist](spec/backup.md#pixel-change-and-restore). Other writes remain unverified.

## 0. Record the reference bike

[Done](spec/bike.md). Cyclist and Kinora established the components, firmware, gearing,
lever assignments, shift profiles, multi-shift, adjustments and gear usage.

## 1. Read the bike

[Chrome and Bleak](spec/access.md) received gears and battery data. Shifter levels are intermittent.
Check rear shifts in the browser, sleep, link loss, explicit reconnect and clean disconnect.
Verify the component inventory and firmware separately from the Bluetooth LE version.
Keep connection errors and packet warnings separate from the bike’s fault history.

## 2a. Verify a setting

The [Mac check](spec/access.md#live-buttons) detected a remapped lever after owner login.
Two [setup reads](spec/settings.md#bike-check) agreed with live mode and positions. Neither supplied gearing.
Check the battery tags at a different charge level.
See the [next measurement](spec/protocol.md#next-measurement).
Both levers reported 4.3.0 with their assignments. Verify slot mapping on a second pairing.
Test recovery after Bluetooth loss and app exit. Normal shifting must return in each case.
Never reconnect to setup automatically.

## 2b. Back up the affected settings

Repeat this step for each operation. [Two Cyclist sessions](spec/backup.md) agreed on 23 visible
fields. A partial backup cannot restore the entire bike.

- Identify every field the operation can change, including fields sent together.
- Save and reopen two independent readings from the same bike. Compare every affected setting,
  model and firmware version with Cyclist. Exclude timestamps and live readings from this comparison.
- Verify how to restore each affected value. Keep the operation read-only until its scope and
  recovery are known. Unrelated gaps in the full backup do not block it.

## 3. Buttons

**Verified on one pairing.** Both native writes persisted. After restoration all 23 Cyclist
fields matched. The first checker expected a Y press. The revised checker accepts X or Y
with a matching release and echo. It has passed replay and simulation.

- Verify the revised checker and separate readback on the bike. Confirm normal shifting after exit.
- Before expanding support, verify wireless destinations, model identification and recovery after
  link loss. Review short writes and Shimano’s terms and warranty.
- All four [pickers](spec/backup.md#wireless-buttons) offered the same ten functions. Test duplicate
  restrictions and button search. Verify the remaining codes and physical mapping on the bike.
- Check each new change and its undo through Cyclist. Compare the [recorded exchanges](tools/README.md#verify-a-recording)
  before a direct trial.

Change one setting on a stationary bike. Show the original and the readback. Reconnect in
Cyclist to verify persistence. Restore and recheck all affected values. Never retry automatically.

## 4–6. Remaining settings

The web app rehearses the 18 visible settings and compares changes and restores offline.
The [trial checker](tools/README.md#review-a-settings-trial-offline) covers drivetrain,
multi-shift and wireless samples. Check the [eight rear reads](spec/settings.md#rear-unit-reads)
in two independent sessions. Compare with Cyclist, confirm the front route separately and
verify the scope of each operation before enabling writes.

| Area | Verify before a trial |
|---|---|
| Shift modes | Tooth counts, S1/S2 maps, compensation, intervals, position control and active mode |
| Multi-shift | Both directional limits, speed and enablement |
| Fine adjustment | Battery and setup requirements, then a single step with the original offset visible |
| Wireless and maintenance | Recovery after a connection change, pairing, naming, gear usage and error history |

Keep protocol logic in [di2](di2/). Test each binding with the same samples. Native apps may
follow if browser support falls short. Confirm the name and Android package before publishing.
