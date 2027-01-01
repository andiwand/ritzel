import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
const { createDi2, bluetoothSupport } = await import(pathToFileURL("index.js"));
const api = await createDi2();

function install(t, requestDevice) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true, value: requestDevice ? { bluetooth: { requestDevice } } : {},
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "navigator", descriptor);
    else delete globalThis.navigator;
  });
  const link = api.bluetooth();
  t.after(() => link.close());
  return link;
}

function view(bytes) {
  const array = Uint8Array.of(255, ...bytes, 255);
  return new DataView(array.buffer, 1, bytes.length);
}

// This peripheral deliberately offers no write API or serial number.
function bike() {
  const calls = [];
  const device = Object.assign(new EventTarget(), { name: "private-name", id: "private-id" });
  const items = new Map();
  for (const [key, bytes] of [
    ["gears", null], ["battery", [0]], ["model", [82, 68]], ["firmware", [52, 46, 49]],
  ]) {
    const item = Object.assign(new EventTarget(), {
      properties: { read: !!bytes, notify: ["gears", "battery"].includes(key) },
      async startNotifications() { calls.push("subscribe " + key); },
      async readValue() { calls.push("read " + key); return view(bytes); },
      send(data) {
        this.value = view(data);
        this.dispatchEvent(new Event("characteristicvaluechanged"));
      },
    });
    items.set(key, item);
  }
  device.gatt = {
    connected: false,
    async connect() { calls.push("connect"); this.connected = true; return this; },
    disconnect() {
      if (!this.connected) return;
      this.connected = false;
      calls.push("disconnect");
      device.dispatchEvent(new Event("gattserverdisconnected"));
    },
    async getPrimaryService(service) {
      calls.push(service);
      return {
        async getCharacteristic(id) {
          for (const [key, item] of items) {
            const uuid = api.uuid(key);
            if (uuid.service === service && uuid.characteristic === id) return item;
          }
          throw new DOMException("private-id", "NotFoundError");
        },
      };
    },
  };
  return { device, items, calls };
}

test("the simulator works without the browser API and implements the same lifecycle", async t => {
  const live = install(t);
  assert.equal(bluetoothSupport(), "unsupported");
  assert.equal((await live.connect()).issue, "unsupported");
  const link = api.simulator();
  const states = [];
  const off = link.observe(state => states.push(state.status));
  assert.equal((await link.scan()).status, "selected");
  assert.equal((await link.connect()).snapshot.demoProfile.components.length, 5);
  assert.equal(link.show("lowBattery").snapshot.battery, 12);
  assert.equal(link.show("wrongDevice").issue, "wrongDevice");
  assert.equal(link.show("badPacket").snapshot.problem, "invalidLength");
  assert.equal(link.disconnect().snapshot.demoProfile, null);
  off();
  link.show("missing");
  assert.deepEqual(states, ["idle", "selected", "connected", "connected", "failed", "connected", "idle"]);
  link.close();
});

test("secure context, user choice and safe cancellation", async t => {
  let calls = 0;
  const link = install(t, async () => {
    calls++;
    throw new DOMException("private-id", calls === 1 ? "NotFoundError" : "SecurityError");
  });
  Object.defineProperty(globalThis, "isSecureContext", { configurable: true, value: false });
  try {
    assert.equal((await link.scan()).issue, "insecure");
    assert.equal(calls, 0);
  } finally { delete globalThis.isSecureContext; }
  assert.equal((await link.connect()).issue, "cancelled");
  assert.equal((await link.scan()).issue, "permission");
  assert.doesNotMatch(JSON.stringify(link.state), /private/);
});

test("read only allowed values, handle offset DataViews, loss, reselect and cleanup", async t => {
  const { device, calls, items } = bike();
  const choices = [];
  const link = install(t, async options => { choices.push(options); return device; });
  let updates = 0;
  const off = link.observe(() => { updates++; });
  assert.equal(choices.length, 0);
  assert.equal((await link.scan()).status, "selected");
  assert.equal(device.gatt.connected, false);
  assert.deepEqual(choices[0].filters, [
    { services: ["000018ff-5348-494d-414e-4f5f424c4500"] },
    { services: [api.uuid("gears").service] },
  ]);
  assert.deepEqual(choices[0].optionalServices, [api.uuid("battery").service, api.uuid("model").service]);
  const { snapshot } = await link.connect();
  assert.equal(snapshot.battery, 0);
  assert.equal(snapshot.model, "RD");
  assert.equal(snapshot.firmware, "4.1");
  assert.equal(snapshot.demoProfile, null);
  assert.deepEqual(calls, ["connect", api.uuid("gears").service, "subscribe gears",
    api.uuid("battery").service, "subscribe battery", "read battery", api.uuid("model").service,
    "read model", "read firmware"]);
  const gear = items.get("gears");
  const packet = new Uint8Array(17);
  packet.set([255, 255, 5, 12], 3);
  gear.send(packet);
  gear.send([0, 0, 0]);
  assert.equal(link.state.snapshot.problem, "none");
  assert.equal(link.state.snapshot.rear.number, 5);
  items.get("battery").send([85]);
  assert.equal(link.state.snapshot.battery, 85);
  assert.doesNotMatch(JSON.stringify(link.state), /private/);
  device.gatt.disconnect();
  assert.equal(link.state.status, "lost");
  assert.equal(link.state.snapshot.rear, null);
  gear.send(packet);
  assert.equal(link.state.snapshot.rear, null);
  await link.connect();
  assert.equal(choices.length, 1);
  const before = updates;
  gear.send(packet);
  assert.equal(updates, before + 1);
  off();
  link.disconnect();
  assert.equal(device.gatt.connected, false);
  assert.equal(link.state.snapshot.battery, null);
  await link.connect();
  assert.equal(choices.length, 2);
  assert.equal(updates, before + 1);
  link.close();
  assert.equal(device.gatt.connected, false);
});

test("leaving the page releases the bike and clears shifter levels", async t => {
  const page = new EventTarget();
  for (const name of ["addEventListener", "removeEventListener"]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value: page[name].bind(page) });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const { device, items } = bike();
  let choices = 0;
  const link = install(t, async () => { choices++; return device; });
  await link.connect();
  items.get("gears").send([6, 0x12, 0x11, 0, 0, 15]);
  assert.equal(link.state.snapshot.leftCell, "high");
  page.dispatchEvent(new Event("pagehide"));
  assert.equal(device.gatt.connected, false);
  assert.equal(link.state.status, "idle");
  assert.equal(link.state.snapshot.leftCell, null);
  await link.connect();
  assert.equal(choices, 2);
  assert.equal(link.state.snapshot.rightCell, null);
  link.close();
});

test("replay RD-R7150 shifts through simulated notifications", async t => {
  const { device, items } = bike();
  items.delete("model");
  items.get("firmware").readValue = async () => view([...new TextEncoder().encode("4.1.0.0")]);
  const link = install(t, async () => device);
  await link.connect();
  items.get("battery").send([60]);
  const gears = items.get("gears");
  const sequence = [
    [1, 4], [2, 4], [1, 4], [1, 3], [1, 2], [1, 3], [1, 4],
    [2, 4], [2, 7], [1, 7], // Kinora check with physical chainring changes.
  ];
  for (const [front, rear] of sequence) {
    const packet = new Uint8Array(17);
    packet.set([front, 2, rear, 12], 3);
    gears.send(packet);
    const { snapshot } = link.state;
    assert.deepEqual(snapshot.unverifiedFront, { number: front, count: 2 });
    assert.deepEqual(snapshot.rear, { number: rear, count: 12 });
    assert.equal(snapshot.problem, "none");
  }
  assert.equal(link.state.snapshot.battery, 60);
  assert.equal(link.state.snapshot.model, null);
  assert.equal(link.state.snapshot.firmware, "4.1.0.0");
  link.close();
});

test("missing optional data is allowed, a different device is rejected", async t => {
  const { device, items } = bike();
  const link = install(t, async () => device);
  items.delete("model");
  items.delete("battery");
  assert.equal((await link.connect()).status, "connected");
  assert.equal(link.state.snapshot.model, null);
  assert.equal(link.state.snapshot.firmware, "4.1");
  link.disconnect();
  items.delete("gears");
  assert.equal((await link.connect()).issue, "wrongDevice");
  assert.equal(link.state.snapshot.phase, "wrongDevice");
  assert.equal(device.gatt.connected, false);
});

test("a late connection is released after closing the link", async t => {
  const { device } = bike();
  let resolve;
  device.gatt.connect = () => new Promise(done => { resolve = done; });
  const link = install(t, async () => device);
  await link.scan();
  const pending = link.connect();
  link.close();
  assert.equal((await pending).status, "idle");
  device.gatt.connected = true;
  resolve(device.gatt);
  await Promise.resolve();
  assert.equal(device.gatt.connected, false);
});

test("cancel while choosing never opens the peripheral", async t => {
  const { device, calls } = bike();
  let resolve;
  const link = install(t, () => new Promise(done => { resolve = done; }));
  const pending = link.connect();
  link.disconnect();
  resolve(device);
  assert.equal((await pending).status, "idle");
  assert.deepEqual(calls, []);
});

test("failed subscription falls back to one read and drops failed listeners", async t => {
  const { device, items } = bike();
  const link = install(t, async () => device);
  const battery = items.get("battery");
  battery.startNotifications = async () => { throw new DOMException("unavailable"); };
  assert.equal((await link.connect()).snapshot.battery, 0);
  battery.send([30]);
  assert.equal(link.state.snapshot.battery, 0);
});

test("discovery deadline releases the peripheral and ignores late services", async t => {
  const { device } = bike();
  const link = install(t, async () => device);
  await link.scan();
  const original = globalThis.setTimeout;
  let expire, resume;
  globalThis.setTimeout = callback => { expire = callback; };
  try {
    device.gatt.getPrimaryService = () => new Promise(resolve => { resume = resolve; });
    const connecting = link.connect();
    await Promise.resolve();
    expire();
    assert.equal((await connecting).issue, "timeout");
    assert.equal(device.gatt.connected, false);
    resume({});
    await Promise.resolve();
    assert.equal(link.state.snapshot.phase, "connectionFailed");
  } finally { globalThis.setTimeout = original; }
});

test("a delayed initial read cannot overwrite a notification", async t => {
  const { device, items } = bike();
  const link = install(t, async () => device);
  const battery = items.get("battery");
  battery.readValue = async () => {
    battery.send([0]);
    return view([80]);
  };
  assert.equal((await link.connect()).snapshot.battery, 0);
});

test("the initial gear read only yields to a notification of the same kind", async t => {
  const cells = [6, 0x11, 0x12, 0, 0, 7];
  const gears = new Uint8Array(17);
  gears.set([5, 12], 5);
  const { device, items } = bike();
  const link = install(t, async () => device);
  const gear = items.get("gears");
  gear.properties.read = true;
  for (const [notification, read, rear, left] of [
    [gears, cells, 5, "high"],
    [cells, gears, 5, "high"],
    [cells, [6, 0x11, 0x12, 0, 0, 0], undefined, "high"],
    [new Uint8Array(17), gears, 5, null],
    [[0, 0, 0, 0, 0, 0], cells, undefined, "high"],
  ]) {
    gear.readValue = async () => {
      gear.send(notification);
      return view(read);
    };
    const { snapshot } = await link.connect();
    assert.equal(snapshot.rear?.number, rear);
    assert.equal(snapshot.leftCell, left);
    link.disconnect();
  }
});

test("disconnect during discovery stops subsequent reads", async t => {
  const { device, items, calls } = bike();
  const link = install(t, async () => device);
  items.get("battery").readValue = async () => {
    device.gatt.disconnect();
    return view([85]);
  };
  assert.equal((await link.connect()).status, "lost");
  assert.equal(link.state.snapshot.battery, null);
  assert.ok(!calls.includes("read model"));
});

test("an observer added during publication gets the current state once", async () => {
  const link = api.simulator();
  const updates = [];
  link.observe(state => {
    if (state.status === "connected") link.observe(next => updates.push(next.status));
  });
  await link.connect();
  assert.deepEqual(updates, ["connected"]);
  link.close();
});
