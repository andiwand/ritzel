# What can we read over Bluetooth?

**Measured on 2027-01-01.** Ritzel connected to the [RD-R7150](bike.md) with Bleak on macOS.
The bike advertised Shimano `18FF`. The first three sessions gave the same readings and disconnected cleanly.
Two later [setup reads](settings.md#bike-check) agreed on seven fields. Neither supplied gearing
for an independent check against Cyclist.

| Characteristic | Access observed | Initial reading |
|---|---|---|
| Gear `2AC1` | Notify | Rear 4 of 12, front 1 of 2 |
| Battery `2A19` | Read and notify | 60% |
| Model `2A24` | Absent | Unknown |
| Firmware `2A26` | Read | `4.1.0.0`, matching the Bluetooth LE version in Cyclist |

**Measured.** [Cyclist](bike.md) separately confirmed derailleur firmware `4.4.0`.
The [shift sequence](telemetry.md#gear-notification) matched the owner's expectations.
The [physical check](bike.md#kinora) confirmed both front positions in Kinora. These sessions never opened setup.

## Browser test

**Measured on 2027-01-01.** Chrome 159 on macOS 27.3 connected to the owner-selected RD-R7150
three times using a local build with a diagnostic observer. Each connection showed rear gear 4 and 50%
battery. The decoder also reported front 1, Bluetooth LE version 4.1.0.0 and no model.
Both shifter cells read high on the first connection. Neither level arrived on the second.
Disconnect returned to the start screen each time. The second connection used the chooser again.
On a third connection after Kinora, the page showed rear 4, 50% and two unknown shifter levels.
After page exit and browser closure, CoreBluetooth listed no connected Shimano gear service.

**Measured on 2027-01-01.** After loading both switches in Cyclist, a new Chrome connection
showed 50%, both shifter levels high and gear 1-7, in that order. The owner shifted the front.
Chrome received 1-7 → 2-7 → 1-7. The owner confirmed normal shifting. Brief length warnings
cleared on the next reading. Chrome disconnected and CoreBluetooth reported no remaining gear
connection. Live rear changes, sleep and link loss still need browser tests.

**Source.** The [web observer](../website/app/readings.js) waits 500 ms before showing a length
warning between otherwise identical readings with a known gear. The decoder still reports every
error. Changed values, invalid values and disconnections appear immediately.

## Riding data

**Source.** Shimano lists the [3GK0A manual for the R7150](https://si.shimano.com/en/manual/search?component=Rear+Derailleur&generation=R7150).
Its [wireless section, page 2](https://si.shimano.com/en/pdfs/um/3GK0A/UM-3GK0A-005-ENG.pdf#page=2)
describes gear, system and lever battery information and adjustment mode for compatible receivers.
It does not give the GATT encoding or promise all fields to every receiver. Adjustment mode alone gives no offset.

**Source.** The [RD-M8250 observations](https://github.com/vanderkley/garmin-edge-di2/blob/main/docs/PROTOCOL.md)
report advertising via Shimano `18FF` and gear notifications via Shimano `18EF`. The two can differ.
The measurements are from a single-chainring drivetrain. The [telemetry notes](telemetry.md) list what
Ritzel decodes. A D-FLY channel event by itself does not identify a stored physical button assignment.

**Source.** [MDN's device chooser documentation](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice)
and [Chrome's GATT guide](https://developer.chrome.com/docs/capabilities/bluetooth) describe a secure origin,
a user gesture, service filters, optional services and fresh service discovery after a disconnect.
Ritzel filters for either Shimano advertisement or runtime service, then requests only gear, battery,
model and firmware characteristics. It never opens the setup service. The browser owns the chooser.
The Python adapter uses [Bleak discovery](https://bleak.readthedocs.io/en/latest/api/scanner.html)
and the [Bleak GATT client](https://bleak.readthedocs.io/en/latest/api/client.html) with the same scope.

## Settings

**Measured on 2027-01-01.** The RD-R7150 listed Shimano `2AF9` with notification or indication
support during both shift tests. One connection dropped after 42 gear reports. A new connection
succeeded. These telemetry tests checked only the characteristic properties.

### Owner login

**Measured on 2027-01-01.** The [standalone Mac check](../tools/check_login.py) received two ordered
positive login replies from the owner's Cube and confirmed disconnection. It sent only the login
exchange. There was no button mode, settings request, retry or configuration change.
The tool authenticates separately for each connection.

**Source.** [Bleak on macOS](https://bleak.readthedocs.io/en/latest/backends/macos.html) leaves
Bluetooth pairing prompts to the OS. The separate Di2 login uses the
[Swift Click client](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/swift_click/ble/etube.py)
in a local checkout. Only the standalone check asks for the owner's passkey in a secure Mac field.
It sends no passkey to the website and saves no credentials, device names or login traffic.
[Button mode](https://github.com/benoitzelsmann/swift-click/blob/d6c4da2bd07d02a42763b5bc860d784a047830ac/docs/DI2.md)
can suspend shifting. The default check stops before requesting that mode.

### Live buttons

**Measured on 2027-01-01.** A separate [Mac check](../tools/README.md) authenticated once,
entered temporary button mode and received [all four paddle events](telemetry.md#wireless-switch-reports)
on `2AF9`. The codes agreed with the four functions shown in Cyclist. The exit write succeeded
and Bleak confirmed disconnection. The owner confirmed normal shifting afterward.
No settings were changed. Recovery after an unexpected disconnect or app exit remains untested.

**Measured on 2027-01-01.** A second button session saw no switch reports during startup
or the four seconds before the cue. The first tap on each lever already carried both functions.
All [14 reports](telemetry.md#wireless-switch-reports) agreed with the first session.
The exit write and disconnect succeeded. The owner again confirmed normal shifting.

**Measured on 2027-01-01.** A lever identification test timed out. Exit and disconnection succeeded
and the owner confirmed normal shifting. A fresh owner-authorized session matched the
[battery slots](telemetry.md#shifter-batteries) to both levers with one tap each.
Both taps produced press, hold and release. The tool exited button mode and disconnected.

**Measured.** Replaying the four previously observed function codes against both
[Cyclist records](bike.md#local-comparison) matched all four labels. The Mac comparison tool
requires automatic side detection in the current connection. It compares only after disconnect.

**Measured on 2027-01-01.** After the [left X trial](backup.md#wireless-buttons), a Mac comparison
timed out without notifications and exited button mode. In a new session the Mac identified both
levers, read all four live functions and disconnected. All matched the restored Cyclist reading.

**Measured on 2027-01-01.** In a second trial Cyclist changed only left X to Front Shift Next.
After Cyclist disconnected, a new Mac session identified both levers and read 15/3 on the left
and 5/4 on the right. It exited button mode, disconnected and exported the four labels. A fresh
Cyclist connection confirmed all four. This establishes that the live reading tracks this saved
change on this pairing. The Mac did not request a shifter version or write settings.

**Measured on 2027-01-01.** A Mac check failed before the paddle prompt. A fresh owner login
reached the prompt without a usable lever layout. We cancelled with Ctrl+C while waiting for
a tap. The exit command completed and Bleak confirmed disconnection. The owner confirmed
normal shifting afterward. No settings changed. Abrupt link loss and process termination
remain untested.

### Stored assignments

**Source.** Shimano describes [a separate E-TUBE connection procedure for RD-R7150](https://si.shimano.com/en/pdfs/um/7J4MW/UM-7J4MW-002-ENG.pdf#page=4)
and [switch assignment in Cyclist](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=82).
Its [FAQ](https://bike.shimano.com/en-NA/support-and-service/faq/EPC0A.html) discusses passkey pairing
and loss of normal operation while connected. The [Web Bluetooth secure characteristic test](https://webbluetoothcg.github.io/manual-tests/characteristic_secure/)
illustrates a platform pairing prompt. None of these documents provides a third-party request and response
for reading an RD-R7150 button assignment. This review found no documented public interface for that operation.
The regular Web Bluetooth and Bleak adapters never collect a passkey.

**Source.** [BikeControl](https://bikecontrol.app/blog/bikecontrol-7-3-di2-biketerra-steering/)
reports reading, changing and restoring paddle assignments. Its
[public module](https://github.com/OpenBikeControl/bikecontrol/blob/d53be610618f4566449cd1cbce774fbd93cc0b56/prop_public/lib/devices/shimano/shimano_config.dart)
omits the protocol. Its automatic setup changes shifting until restored. Avoid it for read-only checks.
An [RD-R7150 report](https://github.com/OpenBikeControl/bikecontrol/issues/108) describes button events.

**Source.** [Shimano’s Switch instructions, page 83](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=83)
require a press on each wireless lever to load current assignments. Skipping the prompt leaves them unknown.

**Source.** Cyclist 5.4.8 for Android checks four pairing positions on the rear derailleur.
It resolves a paired product from its identifier and assigns the position to the unit.
The Switch prompt starts a listener and requests shifter firmware separately. Its read callback
matches the pairing field and checks version status. We found no press-free read in this path.
Ritzel does not request the private identifiers.

**Measured on 2027-01-01.** The Mac used the [lever read](backup.md#offline-switch-check)
on the current battery report’s positions. Left slot 1 returned X/Y codes 2/3 and right slot 0
returned 5/4. Both reported 4.3.0, matching Cyclist. The setup reply began with
`33 01 2E 44 00 00`, consistent with 4.4.0. See the [native trial](backup.md#native-left-x-trial).

**Source.** In Cyclist 5.4.8, the customization callback passes press parameters to
`DcasWSwitchUnit.updateWirelessSettingValues`. The app takes four bytes starting at offset 3
and uses the low five bits of each function. X and Y use the first two. These offsets are inside
Cyclist's parameter array. The [observed Bluetooth report](telemetry.md#wireless-switch-reports)
has an additional leading byte.

**Unknown.** Verify that slot mapping holds across pairings and that a complete read belongs to
the expected model and firmware before using these values in a backup.

## Checks on the owner's stationary bike

These are proposed measurements. Keep all identifiers, screenshots and captures private.

1. Use the [step 0 reference](bike.md#check-the-bike). Disconnect E-TUBE and verify normal shifting before another connection.
2. With the bike awake, choose it in a supported browser. Note OS and browser version, whether it appears,
   whether gear notifications and battery work, and which optional readings are absent. Compare physical
   gears and both chainrings to Kinora. Observe sleep, explicit reconnect, disconnect and normal shifting.
3. If browser discovery or reads fail, disconnect and repeat with the Python adapter on the same bike.
   Compare outcomes one connection at a time. A different result can isolate a browser or OS limitation.
4. Only after step 1 of the plan succeeds, investigate one documented or independently understood read
   of a known button assignment with the owner's normal pairing. Stop if authorization or meaning is unclear.
   Compare against Cyclist, disconnect and check normal operation. No speculative commands or setup retries.
5. Before implementing a write, verify a backup of all settings it can affect on the real bike.
   See [step 2b](../PLAN.md#2b-back-up-the-affected-settings).
