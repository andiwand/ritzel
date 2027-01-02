# Plan

Match [E-TUBE PROJECT Cyclist’s bike functions](spec/cyclist.md) on the Shimano 105 Di2 2×12
with RD-R7150. Build for the web first. Keep data local. Include firmware updates in the plan.

**Current limit.** The public site reads the bike and edits the demo. Optional
[Chrome setup on Mac](tools/README.md#local-chrome-setup-on-macos) runs the local owner tools.
That integration has only been simulated. Left X is the only change measured in both directions
on one pairing [directly on macOS](spec/backup.md#native-left-x-trial) and
[through Cyclist](spec/backup.md#pixel-change-and-restore).

## 0. Record the reference bike

[Done](spec/bike.md). The reference covers components, firmware, gearing, buttons,
shift profiles, multi-shift, adjustments and gear use.

## 1. Read the bike

[Chrome and Bleak](spec/access.md) received gears and battery data. Shifter levels are intermittent.
The site counts gear visits and keeps packet warnings separate from recorded faults.
Check rear shifts, sleep, link loss, explicit reconnect and clean disconnect. Verify component
inventory and firmware separately from the Bluetooth LE version.

## 2a. Verify a setting

[Two Cyclist sessions](spec/backup.md) agreed on 23 visible fields. Two [setup reads](spec/settings.md#bike-check)
matched live mode and positions. Neither supplied gearing. Recheck battery tags at another charge level.

## 2b. Back up the affected settings

- Compare the [eight rear reads](spec/settings.md#rear-unit-reads) across two independent sessions.
  Save and reopen [matching groups](spec/backup.md#operation-files). Check every affected field,
  including values sent together, and verify recovery before enabling a change.
- Confirm the [front route and reply format](spec/settings.md#shift-maps). Check two recordings
  against Cyclist. A partial backup cannot restore the entire bike.

## 3. Buttons

Both native Left X writes persisted. After restoration all 23 Cyclist fields matched. The revised
checker accepts X or Y with matching release and echo. Both levers reported 4.3.0.

- Verify the updated checker, tap identification and separate readback on the bike.
- Test setup exit after Bluetooth loss and app exit. Confirm normal shifting. Never reconnect automatically.
- Verify model and slot detection on a second pairing, duplicate rules, remaining function codes
  and physical mapping. [Check both directions](tools/README.md#verify-a-recording) before each new trial.

## 4–6. Settings, maintenance and release

The demo supports profile management, naming and pairing. The [offline checker](tools/README.md#review-a-settings-trial-offline)
covers gearing, compensation, mode, multi-shift, rear adjustment and wireless samples.

| Area | Remaining work |
|---|---|
| Shift profiles | Verify maps, profile intervals, mode selection and position control on the correct units |
| Multi-shift | Match both limits, speed and individual switch bits with Cyclist |
| Adjustment | Confirm battery requirements, setup, front parameters, one step and undo |
| Wireless | Establish restore paths before changing pairing, names or transmission |
| Maintenance | Verify device history formats against Cyclist. The site imports gear use and records faults manually |
| Firmware | [Local images and wired checks](spec/firmware.md) work offline. Verify the 4.4.0 file source, SM-PCE02 communication, hardware selection, transfer and recovery on test hardware. |
| Release | Verify the applicable Cyclist agreement, distribution rights and name availability. See [release review](docs/release.md) |

Keep protocol logic in [di2](di2/). Test bindings with shared examples. Change one setting on
a stationary bike. Show the original and readback. Reconnect in Cyclist, check persistence,
restore and recheck all affected values. Never retry automatically.
