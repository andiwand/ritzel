# What can we read over Bluetooth?

**Research status.** No Ritzel connection has yet been measured on the [RD-R7150](bike.md).
A browser chooser, a working gear notification and access to a button assignment are three separate checks.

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

**Source.** Shimano describes [a separate E-TUBE connection procedure for RD-R7150](https://si.shimano.com/en/pdfs/um/7J4MW/UM-7J4MW-002-ENG.pdf#page=4)
and [switch assignment in Cyclist](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=82).
Its [FAQ](https://bike.shimano.com/en-NA/support-and-service/faq/EPC0A.html) discusses passkey pairing
and loss of normal operation while connected. The [Web Bluetooth secure characteristic test](https://webbluetoothcg.github.io/manual-tests/characteristic_secure/)
illustrates a platform pairing prompt. None of these documents provides a third-party request and response
for reading an RD-R7150 button assignment. This review found no documented public interface for that operation.
Ritzel never collects a passkey in JavaScript or Python.

**Guess to test.** A paired owner may be able to read a setting through an authorized setup session.
A successful chooser or pairing alone would leave this question open. No setup traffic is implemented.

## Checks on the owner's stationary bike

These are proposed measurements. Keep all identifiers, screenshots and captures private.

1. Complete [step 0](bike.md#check-the-bike), including the installed firmware and screenshots of individual
   assignments. Disconnect E-TUBE and verify normal shifting before another connection.
2. With the bike awake, choose it in a supported browser. Note OS and browser version, whether it appears,
   whether gear notifications and battery work, and which optional readings are absent. Compare physical
   gears and both chainrings to Kinora. Observe sleep, explicit reconnect, disconnect and normal shifting.
3. If browser discovery or reads fail, disconnect and repeat with the Python adapter on the same bike.
   Compare outcomes one connection at a time. A different result can isolate a browser or OS limitation.
4. Only after step 1 of the plan succeeds, investigate one documented or independently understood read
   of a known button assignment with the owner's normal pairing. Stop if authorization or meaning is unclear.
   Compare against Cyclist, disconnect and check normal operation. No speculative commands or setup retries.
5. Configuration changes stay blocked until every setting has a verified backup as specified in [step 2b](../PLAN.md).
