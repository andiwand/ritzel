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

test("the chain lies on the gear in use, for any cassette", () => {
  const cogs = html => html.match(/class="(cog|cog b|on)"/g);
  for (const count of [1, 11, 12, 13]) {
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
