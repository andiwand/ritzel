# @ritzel/di2

A read-only simulator and decoder. Serve the bundled WebAssembly file locally with MIME type
`application/wasm`. Pass `{ wasmURL }` to `createDi2` when a bundler moves it.

```js
import { createDi2 } from "@ritzel/di2";

const di2 = await createDi2();
const session = di2.session();
try {
  const example = session.simulate("ride");
  console.log(example.rear.number); // 7 on the simulated bike
} finally {
  session.close();
}
```

A session cannot open a Bluetooth connection. The host chooses the device and supplies data.
Use one session per connection attempt. Signal `connect()`, then `ready()` after gear service discovery.
Pass only the selected characteristic's bytes to `receive`. Ignore stale callbacks and call `disconnect()`
when the connection ends. Unknown fields are null. Treat `unverifiedFront` as a guess.
