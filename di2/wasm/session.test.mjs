import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
const { createDi2 } = await import(pathToFileURL("index.js"));
const di2 = await createDi2();

test("gear reports update mode and gearing without setup", () => {
  const session = di2.session();
  session.connect();
  session.ready();
  const bytes = Uint8Array.of(0, 5, 255, 2, 2, 7, 12, 0, 0, 0, 0, 248, 8, 6, 0, 18, 0);
  const reading = session.receive("gears", bytes);
  assert.equal(reading.shiftMode, "S1");
  assert.equal(reading.chainrings, "50 - 34T");
  assert.equal(reading.cassette, "11 - 34T");
  bytes[1] = 6;
  assert.equal(session.receive("gears", bytes, true).shiftMode, "S1");
  assert.equal(session.receive("gears", bytes).shiftMode, "S2");
  assert.equal(session.receive("gears", Uint8Array.of(6, 0, 0, 0, 0, 0)).shiftMode, "S2");
  assert.equal(session.disconnect().chainrings, null);
  assert.equal(session.simulate("ride").shiftMode, null);
  session.close();
});

test("decode a settings notification without exposing its padding", () => {
  const frame = Uint8Array.of(0, 0x0b, 0xb0, 18, 0, 1, 2, 3, 4, 5);
  assert.deepEqual(di2.parseSetting(frame), { name: "Cassette", value: "11 - 34T" });
  const battery = Uint8Array.of(0, 0x26, 0x40, 50, 0, 0, 0, 0, 0, 0);
  assert.deepEqual(di2.parseSetting(battery), { name: "Battery 26 40", value: "50" });
  assert.equal(di2.parseSetting(frame.slice(1)), null);
  assert.equal(di2.parseSetting(new Uint8Array(10)), null);
  assert.throws(() => di2.parseSetting(Array.from(frame)), TypeError);
});

test("offline lever reads bind the press, version and release to the requested position", () => {
  const request = Uint8Array.of(0, 0x13, 0x41, 0x20, 0, 1, 3, 0, 0, 0);
  const press = Uint8Array.of(0x33, 0x41, 0x18, 0, 5, 0xe4, 0xe0, 0xe0, 1, 0xff);
  const version = Uint8Array.of(0x33, 0x41, 0x22, 0, 3, 3, 0x43, 0, 0, 0xff);
  const release = Uint8Array.of(0x33, 0x41, 0x18, 0, 0x25, 0xe4, 0xe0, 0xe0, 1, 0xff);
  const events = [request, press, version, release];
  assert.deepEqual(di2.readLever(0, events), { slot: 0, liveX: 5, liveY: 4, version: "4.3.0" });
  assert.equal(di2.readLever(1, events), null);
  for (const bad of [events.slice(1), [...events, release], [request, release, version, press],
    [request, press, version.with(6, 0x44), release], [request.with(1, 0x14), press, version, release]]) {
    assert.equal(di2.readLever(0, bad), null);
  }
  assert.throws(() => di2.readLever(256, events), RangeError);
  assert.throws(() => di2.readLever(0, [Array.from(request)]), TypeError);
});

test("offline left X checks require an ordered exchange for the same lever", () => {
  const before = { slot: 1, liveX: 2, liveY: 3, target: "Front next" };
  const change = Uint8Array.of(0, 0x13, 0x41, 0x20, 1, 1, 0x11, 0x21, 0xff, 0x40, 0);
  const press = Uint8Array.of(0x33, 0x41, 0x18, 1, 0xe2, 3, 0xe0, 0xe0, 1, 0xff);
  const echo = Uint8Array.of(0x33, 0x41, 0x22, 1, 3, 0x11, 0x21, 0xff, 0x40, 0xff);
  const release = Uint8Array.of(0x33, 0x41, 0x18, 1, 0xef, 0x23, 0xe0, 0xe0, 1, 0xff);
  const version = Uint8Array.of(0x33, 0x41, 0x22, 1, 3, 3, 0x43, 0, 0, 0xff);
  const pressX = Uint8Array.of(0x33, 0x41, 0x18, 1, 2, 0xe3, 0xe0, 0xe0, 1, 0xff);
  const releaseX = Uint8Array.of(0x33, 0x41, 0x18, 1, 0x2f, 0xe3, 0xe0, 0xe0, 1, 0xff);
  assert.equal(di2.checkLeftX(before, [change, pressX, echo, releaseX]), "responseMatches");
  assert.equal(di2.checkLeftX(before, [change, pressX, echo, release]), "conflict");
  const events = [change, press, echo, release];
  assert.equal(di2.checkLeftX(before, events), "responseMatches");
  for (let i = 0; i < events.length; ++i) {
    assert.equal(di2.checkLeftX(before, events.slice(0, i)), "incomplete");
  }
  for (const bad of [[change, echo, press, release], [change.slice(1)], [...events, release],
    [change, press, version, release], [change, press, echo, press]]) {
    assert.equal(di2.checkLeftX(before, bad), "conflict");
  }
  for (const fields of [{ slot: 2 }, { liveY: 5 }, { target: "Front up" }]) {
    assert.equal(di2.checkLeftX({ ...before, ...fields }, events), "conflict");
  }
  assert.throws(() => di2.checkLeftX({ ...before, slot: 257 }, events), RangeError);
  assert.throws(() => di2.checkLeftX(before, [Array.from(change)]), TypeError);
  const undo = Uint8Array.of(0, 0x13, 0x41, 0x20, 1, 1, 0x11, 1, 0xff, 0, 0);
  const pressNext = Uint8Array.of(0x33, 0x41, 0x18, 1, 0xef, 3, 0xe0, 0xe0, 1, 0xff);
  const echoUp = Uint8Array.of(0x33, 0x41, 0x22, 1, 3, 0x11, 1, 0xff, 0, 0xff);
  const releaseUp = Uint8Array.of(0x33, 0x41, 0x18, 1, 0xe2, 0x23, 0xe0, 0xe0, 1, 0xff);
  assert.equal(di2.checkLeftX({ ...before, liveX: 15, target: "Front up" },
    [undo, pressNext, echoUp, releaseUp]), "responseMatches");
});

test("read characteristic values, reset and ignore late data", () => {
  const session = di2.session();
  assert.equal(session.connect().phase, "connecting");
  assert.equal(session.ready().battery, null);
  assert.equal(session.receive("battery", Uint8Array.of(0)).battery, 0);
  assert.equal(session.receive("firmware", new TextEncoder().encode("4.1")).firmware, "4.1");
  const bytes = new Uint8Array(17);
  bytes.set([8, 12], 5);
  assert.deepEqual(session.receive("gears", bytes).rear, { number: 8, count: 12 });
  assert.equal(session.snapshot.unverifiedFront, null);
  const cells = session.receive("gears", Uint8Array.of(6, 0x12, 0x11, 0, 0, 7));
  assert.equal(cells.leftCell, "low");
  assert.equal(cells.rightCell, "high");
  assert.equal(cells.rear.number, 8);
  assert.equal(session.receive("battery", Uint8Array.of(255)).problem, "invalidValue");
  assert.equal(session.receive("model", new Uint8Array(65)).problem, "invalidLength");
  assert.equal(session.disconnect().rear, null);
  assert.equal(session.snapshot.leftCell, null);
  assert.equal(session.receive("gears", bytes).problem, "outOfOrder");
  assert.equal(di2.uuid("gears").characteristic, "00002ac1-5348-494d-414e-4f5f424c4500");
  assert.throws(() => session.receive("battery", [1]), TypeError);
  session.close();
  session.close();
});

test("demos are isolated from real sessions", () => {
  const session = di2.session();
  const other = di2.session();
  const demo = session.simulate("ride");
  assert.equal(demo.simulated, true);
  assert.equal(demo.model, "RD-R7150");
  assert.deepEqual(demo.demoProfile.components.map(c => c.model),
    [demo.model, "FD-R7150", "ST-R7170-L", "ST-R7170-R", "BT-DN300"]);
  assert.equal(demo.firmware, demo.demoProfile.components[0].firmware);
  assert.deepEqual(demo.demoProfile.settings.adjustment, { front: 0, rear: -2 });
  assert.equal(demo.demoProfile.examples.buttons.rightX, "rearDown");
  assert.equal(demo.demoProfile.examples.buttons.rightY, "rearUp");
  assert.throws(() => { demo.demoProfile.components[0].model = "replacement"; }, TypeError);
  assert.equal(demo.battery, 86);
  assert.equal(demo.rear.number, 7);
  assert.equal(other.snapshot.phase, "idle");
  assert.equal(session.simulate("missing").battery, null);
  assert.equal(session.snapshot.demoProfile, null);
  assert.equal(session.simulate("badPacket").problem, "invalidLength");
  assert.equal(session.connect().simulated, false);
  assert.equal(session.snapshot.demoProfile, null);
  assert.throws(() => session.simulate("missingCase"), RangeError);
  session.close();
  other.close();
});

test("one right Y assignment preserves X and requires an exact exchange", () => {
  const before = { slot: 0, liveX: 5, liveY: 4 };
  const after = { ...before, liveY: 9 };
  const frames = [
    Uint8Array.of(0, 0x13, 0x41, 0x20, 0, 1, 0x11, 0x30, 0xff, 0x10, 0),
    Uint8Array.of(0x33, 0x41, 0x18, 0, 5, 0xe4, 0xe0, 0xe0, 1, 0xff),
    Uint8Array.of(0x33, 0x41, 0x22, 0, 3, 0x11, 0x30, 0xff, 0x10, 0xff),
    Uint8Array.of(0x33, 0x41, 0x18, 0, 0x25, 0xe9, 0xe0, 0xe0, 1, 0xff),
  ];
  assert.equal(di2.checkSwitch(before, after, frames), "responseMatches");
  assert.equal(di2.checkSwitch(before, after, frames.slice(0, 3)), "incomplete");
  for (const fields of [{ slot: 1 }, { liveY: 4 }, { liveY: 10 }, { liveX: 2 }]) {
    assert.equal(di2.checkSwitch(before, { ...after, ...fields }, frames), "conflict");
  }
  assert.throws(() => di2.checkSwitch(before, { ...after, liveY: 265 }, frames), RangeError);
});

test("provisional settings keep multi-shift limits separate", () => {
  const setting = (...bytes) => di2.parseSetting(Uint8Array.from([...bytes, ...Array(10 - bytes.length).fill(0xff)]));
  assert.deepEqual(setting(0, 11, 0x54, 3), { name: "Interval", value: "Normal" });
  assert.deepEqual(setting(0, 11, 0x64, 2, 3), { name: "Multi-shift limits", value: "2 / 3" });
  assert.deepEqual(setting(0, 11, 0x14, 254, 18), { name: "Rear adjustment", value: "-2" });
  assert.deepEqual(setting(0, 0x40, 0x54, 3), { name: "Wireless", value: "ANT/Bluetooth LE" });
  assert.equal(setting(0, 11, 0x14, 255, 18), null);
});

test("normalized unit replies distinguish explicit FF values from missing setup data", () => {
  const reply = (...bytes) => di2.parseUnitReply(Uint8Array.from(bytes));
  assert.deepEqual(reply(11, 0xb4, 2, 1), { name: "Cassette", value: "11 - 34T" });
  assert.deepEqual(reply(11, 0x14, 255, 18), { name: "Rear adjustment", value: "-1" });
  assert.deepEqual(reply(11, 0x64, 2, 255), { name: "Multi-shift limits", value: "2 / No limit" });
  assert.deepEqual(reply(11, 0x54, 3), { name: "Interval", value: "Normal" });
  assert.deepEqual(reply(0x40, 0x54, 3), { name: "Wireless", value: "ANT/Bluetooth LE" });
  for (const bad of [[], [11, 0x64, 2], [11, 0x50, 3], [11, 0x54, 3, 0], [0, 11, 0x64, 2, 3]]) {
    assert.equal(reply(...bad), null);
  }
  const write = (...bytes) => di2.parseUnitWrite(Uint8Array.from(bytes));
  assert.deepEqual(write(11, 0x60, 2, 255, 0, 0), reply(11, 0x64, 2, 255));
  assert.deepEqual(write(0x40, 0x50, 3), reply(0x40, 0x54, 3));
  assert.equal(write(11, 0x60, 2, 255, 0, 1), null);
  assert.equal(write(11, 0x64, 2, 255), null);
  assert.throws(() => di2.parseUnitReply([11, 0x54, 3]), TypeError);
});

test("rear replies require an exact read and a matching full notification", () => {
  const request = Uint8Array.of(0, 0x13, 11, 0x64, 0);
  const response = Uint8Array.of(0x33, 11, 0x66, 255, 3, 0, 1, 2, 3, 4);
  assert.deepEqual(di2.parseRearResponse(request, response), { name: "Multi-shift limits", value: "No limit / 3" });
  assert.equal(di2.parseRearResponse(request, response.slice(0, 9)), null);
  request[3] = 0x60;
  assert.equal(di2.parseRearResponse(request, response), null);
  assert.deepEqual(di2.parseUnitWrite(Uint8Array.of(11, 0xb0, 18, 0)), { name: "Cassette", value: "11 - 34T" });
  assert.throws(() => di2.parseRearResponse(request, []), TypeError);
});

test("map selectors and position rules retain the original row", () => {
  const request = Uint8Array.of(0, 0x13, 11, 0x7c, 1, 2, 0, 0);
  const response = Uint8Array.of(0x33, 11, 0x7e, 1, 2, 10, 2, 0, 0, 0);
  assert.deepEqual(di2.parseRearResponse(request, response),
    { name: "Gear control front 1", value: "Max 10 / substitute 2" });
  request[4] = 2;
  assert.equal(di2.parseRearResponse(request, response), null);
  const up = { name: "Synchro 2 up", value: "7 -> 5" };
  assert.deepEqual(di2.parseUnitReply(Uint8Array.of(0x32, 0xac, 16, 1, 7, 5)), up);
  assert.deepEqual(di2.parseUnitWrite(Uint8Array.of(0x32, 0xa8, 16, 1, 7, 5)), up);
  assert.equal(di2.parseUnitWrite(Uint8Array.of(0x32, 0xa8, 16, 2, 7, 5)), null);
});

test("front exchanges keep compensation separate from absolute gears", () => {
  const request = Uint8Array.of(0x32, 0xac, 0, 1, 0, 0);
  const parse = (...bytes) => di2.parseFrontExchange(request, Uint8Array.of(...bytes));
  assert.deepEqual(parse(0, 1, 254, 2), { name: "Semi 1 up", value: "2" });
  assert.deepEqual(parse(0, 1, 7, 5), { name: "Synchro 1 up", value: "7 -> 5" });
  for (const bad of [[16, 1, 7, 5], [0, 2, 7, 5], [0, 1, 254, 5], [], [0, 1, 7, 5, 0]]) {
    assert.equal(parse(...bad), null);
  }
  assert.throws(() => di2.parseFrontExchange([], request), TypeError);
  assert.deepEqual(di2.parseFrontExchange(Uint8Array.of(10, 156, 0), Uint8Array.of(2)),
    { name: "Front shift interval", value: "Very slow" });
  assert.deepEqual(di2.parseUnitWrite(Uint8Array.of(11, 0, 6)), { name: "Active shift mode", value: "S2" });
});
