import assert from "node:assert/strict";
import { test } from "node:test";
import { app, start } from "./views.js";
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
    for (const detail of [null, "buttons", "modes", "multi", "adjust"]) {
      const html = app(real({ battery: 50, rear: { number: 1, count: 12 } }, { tab, detail }));
      assert.doesNotMatch(html, /data-act="(set|write|open|easier|harder)"|<select/);
    }
  }
});

test("missing readings are not zero", () => {
  const html = app(real());
  assert.match(html, /hasn't told its battery level/);
  assert.doesNotMatch(html, /\b0%<\/strong>/);
  assert.match(app(real({ battery: 0 })), /0%<\/strong>/);
});

test("the front chainring stays open until it is known", () => {
  const html = picture({ rear: { number: 1, count: 12 } });
  assert.equal(html.match(/class="on"/g).length, 1);
  assert.equal(picture().match(/class="on"/g), null);
  assert.equal(picture({ rear: { number: 11, count: 11 } }).match(/<rect/g).length, 13);
});

test("without Bluetooth only the demo is offered", () => {
  const link = { status: "idle", issue: null };
  assert.doesNotMatch(start({ support: "unsupported", link }), /data-act="connect"/);
  assert.match(start({ support: "unsupported", link }), /data-act="demo"/);
  assert.match(start({ support: "available", link }), /data-act="connect"/);
});
