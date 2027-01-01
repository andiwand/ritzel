import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { batteryPacket, changeRequest, drawers, exchanges, gearPacket, kinds, paddlePacket } from "./data.js";

const text = bytes => bytes.map(b => b.text).join(" ");

test("packets follow the layouts in spec/telemetry.md", () => {
  const gears = gearPacket(1, 4);
  assert.equal(gears.length, 17);
  assert.equal(text(gears.slice(3, 7)), "01 02 04 0C");
  // di2_apply also uses the type, mode, chainrings and cassette.
  const ignored = gears.flatMap((b, i) => b.note.includes("does not interpret") ? [i] : []);
  assert.deepEqual(ignored, [2, 7, 8, 9, 10, 11, 12]);
  assert.equal(text(batteryPacket(50)), "32");
  assert.equal(text(paddlePacket(2, 0)), "33 41 18 01 02 E3 E0 E0 01 FF");
  assert.equal(text(paddlePacket(15, 1).slice(4, 6)), "2F E3");
});

// The same bytes as SwitchTrial::expected_request in di2/src/switch_trial.cpp.
test("the change request matches the offline model", () => {
  assert.equal(text(changeRequest("Front Shift Next")), "00 13 41 20 01 01 11 21 FF 40 00");
  assert.equal(text(changeRequest("Front shift up")), "00 13 41 20 01 01 11 01 FF 00 00");
  assert.ok(exchanges.write.steps.some(s => s.code === text(changeRequest("Front Shift Next"))));
});

test("the page and the reference list the same tags", () => {
  const spec = readFileSync(new URL("../../spec/protocol.md", import.meta.url), "utf8");
  assert.equal(new Set(drawers.map(d => d.tag)).size, drawers.length);
  assert.ok(drawers.every(d => Object.hasOwn(kinds, d.kind)));
  const table = spec.split("| Tag | Setting |")[1].split("\n\n")[0];
  const tags = table.split("\n").flatMap(row => row.split("|")[1]?.match(/[0-9A-F]{2} [0-9A-F]{2}/g) ?? []);
  assert.deepEqual(drawers.map(d => d.tag).sort(), tags.sort());
});

test("only the live readings are shown as working in Ritzel", () => {
  assert.deepEqual(Object.keys(exchanges).filter(key => exchanges[key].now), ["gears"]);
});
