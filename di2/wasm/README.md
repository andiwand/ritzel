# @ritzel/di2

Read-only bike data or a local simulator for a static site. Serve `index.js`, `link.js`, `di2.mjs`
and `di2.wasm` together from the same origin. Use MIME type `application/wasm` for the binary.
Pass `{ wasmURL }` to `createDi2` if a bundler moves it.

## One interface for both modes

```js
import { createDi2, bluetoothSupport } from "@ritzel/di2";

const api = await createDi2();
const demo = api.simulator();
const off = demo.observe(({ status, issue, snapshot }) => {
  // Render the state here. Label all simulated readings as demo data.
});
await demo.connect();
demo.show("lowBattery");
demo.disconnect();
off();
demo.close();
```

For a real bike, create `api.bluetooth()` instead. Initialize the module before installing the click
handler. Call `link.connect()` directly inside a user gesture to open the browser's filtered chooser
and connect to the chosen bike. To separate selection and connection, call `await link.scan()`
from the click and then `await link.connect()` only if the status is `selected`.

Use only your own stationary bike after disconnecting E-TUBE. Chrome on macOS connected twice to one RD-R7150.
The browser handles permissions. Never collect passkeys in the page.

- `bluetoothSupport()` reports `insecure`, `unsupported` or `available`. Availability only covers the API.
- `observe(callback)` immediately reports the current state and returns an unsubscribe function.
  The same state is available as `link.state`. See [the types](index.d.ts) for the status and issue strings.
- Cancellation returns to idle. After signal loss, `lost` clears the readings and `connect()` retries the
  same choice with fresh discovery. There is no background retry. `disconnect()` forgets the local choice.
  `close()` also releases observers. Close the old link before changing modes.
- Render absent fields as unknown. On the [tested 2×12](../../spec/bike.md#kinora), `unverifiedFront` reports 1 for small and 2 for large.
  Only populated simulated snapshots have a frozen `demoProfile`. Its `examples` are invented.
  It cannot be used for restore.
- `api.session()` remains available for applications supplying their own transport. Feed it
  characteristic values as `Uint8Array`. Use `receive(key, bytes, true)` for discovery reads
  and `receive(key, bytes)` for notifications. Call `close()` at the end of the session.

Nothing in this package configures the bike, contacts a backend or logs peripheral identifiers.

## Offline settings and switch checks

Live 2×12 gear reports can supply provisional `shiftMode`, `chainrings` and `cassette` labels.
Unknowns are `null`. For a separate 2AFD setup notification, `api.parseSetting(frame)` takes a
`Uint8Array` and returns `{ name, value }` or `null`. The browser never opens setup.

For the offline [Cyclist model](../../spec/settings.md#cyclist-command-model), pass a read tag and
its reply parameters to `api.parseUnitReply(bytes)` or a recorded write tag and its parameters to
`api.parseUnitWrite(bytes)`. Both take a `Uint8Array` and return the same shape as `parseSetting`.
`api.parseFrontExchange(request, parameters)` takes a recorded front request body and its reply
parameters, without the transport header. Map rows must echo the requested selectors.
`api.parseRearResponse(request, response)` takes two `Uint8Array` values and checks a
complete rear request and notification offline.

`api.readLever(slot, events)` checks an isolated Cyclist read from the recorded ST-R7170
4.3.0 profile. Supply four 10-byte values in order. The request, paddle press, version reply and
matching release must refer to the same pairing position. The result is `{ slot, liveX, liveY, version }`
or `null` for a missing or conflicting frame. The position alone cannot identify left or right.

`api.checkSwitch(before, after, events)` checks one isolated X or Y change on either lever.
Pass two objects with `slot`, `liveX` and `liveY`. Use the same pairing position and change exactly
one [live code](../../spec/backup.md#button-codes). The destination is separate.
`api.checkLeftX({ slot, liveX, liveY, target }, events)` still checks the original
`"Front next"` or `"Front up"` trial with left Y on Front down.
Supply four characteristic values as `Uint8Array` objects, including their prefixes.
The 11-byte request precedes three 10-byte replies. An X or Y press shows the old assignment.
The echo repeats the settings and release of the same paddle shows the new assignment.

A prefix returns `incomplete`. Unexpected bytes or extra events return `conflict`.
`responseMatches` means the input fits the recorded exchange. Verify persistence after reconnecting.
