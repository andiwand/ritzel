# Plan

Match [E-TUBE PROJECT Cyclist’s bike functions](spec/cyclist.md) on the Shimano 105 Di2 2×12
with RD-R7150. Build for the web first. Keep data local and leave firmware updates to Shimano.

**Current limit.** Ritzel can display live readings and compare saved files. Only the demo changes
settings. The first proposed bike change is left X on an ST-R7170-L. Recovery after an
unexpected disconnect still needs verification.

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
Confirm slot mapping on a second pairing and read the lever version in the same session.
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

[Cyclist changed and restored left X](spec/backup.md#offline-switch-check). The offline checker
matched three reads and both writes. All 23 fields matched the backup after reconnecting.
The [Mac check](spec/access.md#live-buttons) exited setup on cancellation while connected.

1. Verify the wireless unit and lever positions in the current connection. Check firmware,
   short writes, recovery after link loss and Shimano’s terms and warranty.
2. On the owner’s stationary bike, require the tested models and firmware, current pairing,
   owner login and a fresh backup. Change one value and display the original and the readback.
3. Reconnect in Cyclist to verify persistence. Undo, recheck all affected values, disconnect and
   confirm normal shifting. On interruption, read again before deciding how to recover. Never retry automatically.

Check the remaining pickers, function codes and physical paddle mapping separately.

## 4–6. Remaining settings

| Area | Verify before a trial |
|---|---|
| Shift modes | Tooth counts, S1/S2 maps, compensation, intervals, position control and active mode |
| Multi-shift | Both directional limits, speed and enablement |
| Fine adjustment | Battery and setup requirements, then a single step with the original offset visible |
| Wireless and maintenance | Recovery after a connection change, pairing, naming, gear usage and error history |

Keep protocol logic in [di2](di2/). Test each binding with the same samples. Native apps may
follow if browser support falls short. Confirm the name and Android package before publishing.
