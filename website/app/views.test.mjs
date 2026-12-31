import assert from "node:assert/strict";
import { test } from "node:test";
import { app, start } from "./views.js";
import { firmwareStatus } from "./firmware.js";
import { holdSteps, preview, ratio, shiftPoints, storageKey, valueOf } from "./demo.js";
import { picture } from "./picture.js";

const empty = { battery: null, rear: null, model: null, firmware: null, demoProfile: null };
const real = (snapshot = {}, more = {}) => ({
  link: { status: "connected", issue: null, snapshot: { ...empty, ...snapshot } },
  support: "available", demo: false, tab: "bike", detail: null, gear: null, changes: {}, pending: null, ...more,
});

test("text from the bike is never markup", () => {
  const html = app(real({ model: "<img src=x onerror=alert(1)>", firmware: "\"'&" }));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&#34;&#39;&#38;"));
});

test("a real bike offers nothing to change", () => {
  for (const tab of ["bike", "settings", "backup"]) {
    for (const detail of [null, "buttons", "drivetrain", "modes", "multi", "wireless", "maintenance", "adjust"]) {
      const html = app(real({ battery: 50, rear: { number: 1, count: 12 } }, { tab, detail }));
      assert.doesNotMatch(html, /data-act="(set|write|open|easier|harder|hold|test|front|step)"|<select/);
    }
  }
});

test("missing readings are not zero", () => {
  const html = app(real());
  assert.match(html, /Battery level unknown/);
  assert.doesNotMatch(html, /\b0%<\/strong>/);
  assert.match(app(real({ battery: 0 })), /0%<\/strong>/);
});

test("the chain lies on the gear in use, for any cassette", () => {
  const cogs = html => html.match(/class="(cog|cog b|on)"/g);
  for (let count = 1; count <= 14; count++) {
    for (const number of [1, count]) {
      const html = picture({ rear: { number, count } });
      assert.equal(cogs(html).length, count);
      assert.equal(cogs(html).indexOf('class="on"'), number - 1);
      assert.doesNotMatch(html, /NaN|Infinity/);
    }
  }
  assert.ok(!cogs(picture()).includes('class="on"'));
});

test("without Bluetooth only the demo is offered", () => {
  const link = { status: "idle", issue: null };
  assert.doesNotMatch(start({ support: "unsupported", link }), /data-act="connect"/);
  assert.match(start({ support: "unsupported", link }), /data-act="demo"/);
  assert.match(start({ support: "available", link }), /data-act="connect"/);
});

test("a rejected reading warns about retained values", () => {
  const html = app(real({ problem: "invalidValue", battery: 85 }));
  assert.match(html, /85%/);
  assert.match(html, /Invalid reading/);
  assert.doesNotMatch(app(real({ problem: "none" })), /Invalid reading/);
});

test("stale demo state cannot expose settings on a live bike", () => {
  const pending = { key: "rear", from: 0, to: 1 };
  const html = app(real({ demoProfile: {} }, { tab: "settings", detail: "adjust", pending }));
  assert.doesNotMatch(html, /data-act="(set|write|open)"|role="dialog"/);
});

test("the demo scale covers every step and disables both limits", () => {
  const changes = { rear: -16, front: 16 };
  const html = app(real({ demoProfile: {} }, { demo: true, tab: "settings", detail: "adjust", changes }));
  const scales = [...html.matchAll(/class="ticks"[^>]*>(.*?)<\/div>/g)];
  assert.equal(scales.length, 2);
  for (const [index, [, ticks]] of scales.entries()) {
    const marks = [...ticks.matchAll(/<i class="(.*?)">/g)];
    assert.equal(marks.length, 33);
    assert.equal(marks.findIndex(mark => mark[1] === "on"), index * 32);
  }
  assert.match(html, /data-value="-17"[^>]*disabled/);
  assert.match(html, /data-value="17"[^>]*disabled/);
});

test("firmware comparisons are numeric, model-specific and conservative", () => {
  for (const model of ["RD-R7150", "ST-R7170-L", "ST-R7170-R", "ST-R7170"]) {
    assert.equal(firmwareStatus(model, "4.3.1"), "Newer listed · 4.4.0");
    assert.equal(firmwareStatus(model, "4.4.0"), "Matches list");
    assert.equal(firmwareStatus(model, "4.10.0"), "Ahead of list");
  }
  for (const model of ["FD-R7150", "BT-DN300"]) {
    assert.equal(firmwareStatus(model, "4.2.0"), "Matches list");
  }
  for (const version of [null, "", "0.0.0", "4.1", "4.1.0.0", "4.3.1 beta", "4x3x1", "<b>"]) {
    assert.equal(firmwareStatus("RD-R7150", version), "Unverified");
  }
  for (const model of [null, "other", "RD-R7150-X", "constructor"]) {
    assert.equal(firmwareStatus(model, "4.3.1"), "Unverified");
  }
  assert.match(app(real({ model: "RD-R7150", firmware: "4.3.1" })), /Newer listed · 4.4.0/);
  assert.doesNotMatch(app(real()), /Newer listed|Matches list/);
});

function demo(mode = "manual") {
  const demoProfile = {
    settings: { chainrings: [50, 34], modes: { S1: "semiSynchronized", S2: "synchronized" }, multiShift: true },
    examples: { activeMode: mode, shiftSpeed: "normal", shiftLimit: 2 },
  };
  return real({ demoProfile, rear: { number: 7, count: 12 } }, { demo: true });
}

test("S1 and S2 can share edits within a drivetrain and keep separate profiles", () => {
  const s = demo("S1");
  s.changes[storageKey(s, "frontUp")] = "3";
  assert.equal(preview(s, "frontUp").number, 4);
  assert.equal(valueOf(s, "frontUp", "S2"), "2");
  s.changes.S2 = "1";
  assert.equal(valueOf(s, "frontUp", "S2"), "3");
  s.changes.cassette = "36";
  assert.equal(valueOf(s, "frontUp", "S2"), "2");
  s.changes.cassette = "34";
  s.gear = preview(s, "frontNext");
  assert.deepEqual(preview(s, "frontNext"), { number: 6, count: 12, large: false });
});

test("every offered synchronized shift moves the ratio in the selected direction", () => {
  const s = demo("S2");
  for (const rings of ["50-34", "52-36"]) {
    for (const cassette of ["34", "36"]) {
      s.changes = { rings, cassette };
      for (const key of ["up", "down"]) {
        const points = shiftPoints(s, key);
        assert.ok(points.some(([v]) => v === valueOf(s, key)));
        for (const [point] of points) {
          const [from, to] = point.split("-").map(Number);
          const up = key === "up";
          s.changes[storageKey(s, key)] = point;
          s.gear = { number: from, count: 12, large: !up };
          const next = preview(s, up ? "rearUp" : "rearDown");
          assert.deepEqual(next, { number: to, count: 12, large: up });
          assert.ok((ratio(s, up, to) - ratio(s, !up, from)) * (up ? 1 : -1) > 0);
        }
        delete s.changes[storageKey(s, key)];
      }
    }
  }
});

test("holds respect speed, limits, shift points and the end of the cassette", () => {
  const s = demo("S2");
  const steps = holdSteps(s, "rearUp");
  assert.deepEqual(steps.map(step => step.gear.number), [8, 6]);
  assert.equal(steps[1].gear.large, true);
  s.changes.speed = "fastest";
  s.changes.limit = "all";
  const full = holdSteps(s, "rearUp");
  assert.ok(full[0].delay < steps[0].delay);
  assert.equal(full.at(-1).gear.number, 12);
  s.gear = full.at(-1).gear;
  assert.equal(holdSteps(s, "rearUp").length, 0);
  assert.deepEqual(holdSteps(s, "rearDown").at(-1).gear, { number: 1, count: 12, large: false });
  s.changes.multi = "off";
  assert.equal(holdSteps(s, "rearDown").length, 1);
});
