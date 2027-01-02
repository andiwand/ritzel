import assert from "node:assert/strict";
import { test } from "node:test";
import { baseline, checkChange, buttonRecovery, makeBackup, parseFile, proposals, rehearse, reviewPair, reviewTrial } from "./backup.js";
import { observeReadings } from "./readings.js";
import { openFiles } from "./records.js";
import { compareObservations, parseObservation } from "./observations.js";
import { app, backupActions, backupPanel, observationTable, pairReview, start, trialReview } from "./views.js";
import { firmwareStatus } from "./firmware.js";
import { cassettes, holdSteps, preview, ratio, shiftPoints, storageKey, valueOf } from "./demo.js";
import { picture } from "./picture.js";

const empty = { battery: null, rear: null, model: null, firmware: null, demoProfile: null };
const real = (snapshot = {}, more = {}) => ({
  link: { status: "connected", issue: null, snapshot: { ...empty, ...snapshot } },
  support: "available", demo: false, tab: "bike", detail: null, gear: null, pressed: ["left", "right"], changes: {}, pending: null, ...more,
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

test("provisional gear labels update even when the gear stays the same", () => {
  let receive;
  const seen = [];
  const stop = observeReadings({ observe(fn) { receive = fn; return () => {}; } },
    link => seen.push(app(real(link.snapshot))));
  const gear = { rear: { number: 7, count: 12 }, shiftMode: "S1", chainrings: "50 - 34T", cassette: "11 - 34T" };
  receive(real(gear).link);
  receive(real({ ...gear, shiftMode: "S2" }).link);
  receive(real({ ...gear, shiftMode: "S2", chainrings: null }).link);
  receive(real().link);
  stop();
  assert.match(seen[0], /Provisional · Mode S1 · Chainrings 50 - 34T · Cassette 11 - 34T/);
  assert.match(seen[1], /Mode S2/);
  assert.doesNotMatch(seen[2], /Chainrings/);
  assert.doesNotMatch(seen[3], /Provisional/);
});

test("the reported front position is independent of the rear gear", () => {
  const rear = { number: 4, count: 12 };
  assert.doesNotMatch(app(real({ rear })), /Reported front/);
  const triple = app(real({ rear, unverifiedFront: { number: 2, count: 3 } }));
  assert.doesNotMatch(triple, /\((small|large)\)/);
  for (const number of [1, 2]) {
    const html = app(real({ rear, unverifiedFront: { number, count: 2 } }));
    assert.ok(html.includes(`Reported front position · ${number} of 2`));
    assert.ok(html.includes(number === 1 ? "(small)" : "(large)"));
    assert.match(html, /<strong>4<\/strong>/);
  }
});

test("shifter cells use levels and missing reports stay unknown", () => {
  const html = app(real({ battery: 60, leftCell: "high", firmware: "4.1.0.0" }));
  assert.match(html, /Left shifter battery<\/span><span>High/);
  assert.match(html, /Right shifter battery<\/span><span>Unknown/);
  assert.match(html, /refresh Status in E-TUBE/);
  assert.doesNotMatch(app(real({ leftCell: "high", rightCell: "low" })), /refresh Status/);
  assert.match(html, /60%/);
  assert.match(html, /Bluetooth LE firmware/);
  assert.doesNotMatch(html, /Newer listed/);
});

test("rear gear 1 is the largest sprocket on each demo cassette", () => {
  for (const [largest, teeth] of Object.entries(cassettes)) {
    assert.equal(teeth[0], Number(largest));
    assert.deepEqual(teeth, [...teeth].sort((a, b) => b - a));
    assert.equal(teeth.at(-1), 11);
  }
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
  const changes = { rear: -18, front: 18 };
  const html = app(real({ demoProfile: {} }, { demo: true, tab: "settings", detail: "adjust", changes }));
  const scales = [...html.matchAll(/class="ticks"[^>]*>(.*?)<\/div>/g)];
  assert.equal(scales.length, 2);
  for (const [index, [, ticks]] of scales.entries()) {
    const marks = [...ticks.matchAll(/<i class="(.*?)">/g)];
    assert.equal(marks.length, 37);
    assert.equal(marks.findIndex(mark => mark[1] === "on"), index * 36);
  }
  assert.match(html, /data-value="-19"[^>]*disabled/);
  assert.match(html, /data-value="19"[^>]*disabled/);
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
  const bluetooth = app(real({ model: "RD-R7150", firmware: "4.3.1" }));
  assert.match(bluetooth, /Bluetooth LE firmware/);
  assert.doesNotMatch(bluetooth, /Newer listed|Matches list/);
  assert.doesNotMatch(app(real()), /Newer listed|Matches list/);
});

function demo(mode = "manual") {
  const demoProfile = {
    settings: { chainrings: [50, 34], modes: { S1: "semiSynchronized", S2: "synchronized" }, multiShift: true },
    examples: { activeMode: mode, shiftSpeed: "normal", shiftLimit: 2 },
  };
  return real({ demoProfile, rear: { number: 7, count: 12 } }, { demo: true });
}

test("the button preview uses Cyclist labels without guessing the paddle texture", () => {
  const s = demo();
  s.tab = "settings";
  s.detail = "buttons";
  s.link.snapshot.demoProfile.examples.buttons = {
    leftX: "frontUp", leftY: "frontDown", rightX: "rearDown", rightY: "rearUp",
  };
  const html = app(s);
  for (const label of ["Left X", "Left Y", "Right X", "Right Y"]) {
    assert.ok(html.includes(`aria-label="Try ${label}"`));
  }
  assert.doesNotMatch(html, />Ribbed<|>Smooth</);
});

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

test("the 50/34 and 11–34 demo can reproduce the observed S2 shift points", () => {
  const s = demo("S2");
  s.changes[storageKey(s, "up")] = "7-5";
  s.changes[storageKey(s, "down")] = "2-4";
  for (const [direction, from, to] of [["up", 7, 5], ["down", 2, 4]]) {
    assert.ok(shiftPoints(s, direction).some(([v]) => v === valueOf(s, direction)));
    s.gear = { number: from, count: 12, large: direction === "down" };
    const next = preview(s, direction === "up" ? "rearUp" : "rearDown");
    assert.deepEqual(next, { number: to, count: 12, large: direction === "up" });
  }
});

test("every offered synchronized shift moves the ratio in the selected direction", () => {
  const s = demo("S2");
  for (const rings of ["50-34", "52-36", "46-36"]) {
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

const observation = (readings, date = "2027-01-01") => parseObservation(JSON.stringify({
  format: "ritzel-observation-v1", source: "Cyclist 5.4.8", date, readings,
}));

test("local observations compare only known readings, independent of date", () => {
  const first = observation({ "ST-R7170-L": null, "RD-R7150": "4.3.1", "Rear adjustment": "0" });
  const second = observation({ "RD-R7150": "4.4.0", "Rear adjustment": "0" }, "2027-01-02");
  const rows = compareObservations([first, second]);
  assert.equal(rows.find(r => r.name === "ST-R7170-L").status, "Unknown");
  assert.equal(rows.find(r => r.name === "Rear adjustment").status, "Same");
  assert.equal(rows.find(r => r.name === "RD-R7150").status, "Different");
  assert.match(observationTable([first]), /Newer listed · 4.4.0/);
  assert.doesNotMatch(observationTable([first, second]), /data-act|Newer listed/);
});

test("Cyclist imports distinguish D-FLY channels and the RD function", () => {
  const first = observation({ "Left X": "D-FLY 1", "Right Y": "RD function" });
  const second = observation({ "Left X": "D-FLY 4", "Right Y": "RD function" });
  assert.match(observationTable([first, second]), /1 same · 1 different · 21 unknown/);
  for (const value of ["D-FLY 0", "D-FLY 5", "RD", "Rear next"]) {
    assert.throws(() => observation({ "Left X": value }));
  }
});

test("observation files reject invalid, private and unrelated fields", () => {
  for (const fields of [{}, { serial: null }, { "Rear adjustment": "19" }, { "RD-R7150": "4.1.0.0" },
    { "Left X": "<script>" }, { "S2 down": ["34×17 → 50×21"] }]) {
    assert.throws(() => observation(fields));
  }
  assert.throws(() => observation({ Limit: "No limit" }, "2027-02-29"));
  assert.throws(() => parseObservation("invalid"));
});

test("the observation summary separates unknown fields and version guidance", () => {
  const first = observation({ "ST-R7170-L": "4.3.0", "Left X": "Front up", Wireless: "ANT/Bluetooth LE" });
  const second = observation({ "ST-R7170-L": "4.3.0", "Left X": "Front down" });
  assert.match(observationTable([first]), /3 of 23 readings available/);
  assert.match(observationTable([first]), /wired connection/);
  assert.match(observationTable([first, second]), /1 same · 1 different · 21 unknown/);
});

test("a brief length warning never hides a gear change or survives disconnect", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const results = [];
  let receive;
  const link = { observe(fn) { receive = fn; return () => { receive = null; }; } };
  const stop = observeReadings(link, next => results.push(next.snapshot.problem));
  const send = (problem, number = 1) => receive({ status: "connected", snapshot: {
    problem, rear: { number: 7, count: 12 }, unverifiedFront: { number, count: 2 },
  } });
  send("none");
  send("invalidLength");
  t.mock.timers.tick(250);
  send("none");
  t.mock.timers.tick(500);
  assert.deepEqual(results, ["none"]);
  send("invalidLength");
  send("none", 2);
  assert.deepEqual(results, ["none", "none"]);
  send("invalidLength", 2);
  t.mock.timers.tick(250);
  send("invalidLength", 2);
  t.mock.timers.tick(250);
  assert.equal(results.at(-1), "invalidLength");
  send("invalidValue", 2);
  assert.equal(results.at(-1), "invalidValue");
  send("none");
  send("invalidLength");
  stop();
  t.mock.timers.tick(500);
  assert.equal(receive, null);
  assert.equal(results.at(-1), "none");
});

function pair() {
  const values = {
    "RD-R7150": "4.4.0", "FD-R7150": "4.2.0", "BT-DN300": "4.2.0",
    "ST-R7170-L": "4.3.0", "ST-R7170-R": "4.3.0",
    Chainrings: "50 - 34T", Cassette: "11 - 34T",
    "Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up",
    "S1 front up": "Rear down 2", "S1 front down": "Rear up 2", "S1 interval": "Normal",
    "S2 up": "34×17 → 50×21", "S2 down": "50×30 → 34×24", "S2 interval": "Normal",
    "Multi-shift": "On", Interval: "Normal", Limit: "No limit", Wireless: "ANT/Bluetooth LE",
    "Front adjustment": "0", "Rear adjustment": "-2",
  };
  return ["10:00", "12:00"].map(time => ({
    ...observation(values), capturedAt: `2027-01-01T${time}:00Z`,
  }));
}

test("direct settings stay separate from Cyclist backups and paddle checks", async () => {
  const [before, after] = pair();
  const readings = { Chainrings: "50 - 34T", Cassette: "11 - 36T", "Active shift mode": "S1",
    "Rear adjustment range": "-18 to 18", "Battery charge": "0%", "Battery capacity": "100%" };
  const direct = { ...after, source: "Di2 settings", readings };
  const parsed = parseFile(JSON.stringify(direct));
  assert.match(observationTable([parsed]), /6 of 16 readings available/);
  assert.match(observationTable([parsed, parsed]), /6 same · 0 different · 10 unknown/);
  assert.equal(backupActions([before, parsed]), "");
  assert.throws(() => makeBackup([before, parsed]));
  assert.throws(() => observationTable([parsed, { source: "Live paddles" }]));
  const output = { replaceChildren() {} };
  const files = [direct, makeBackup([before, after])].map(record => ({
    size: 1024, text: async () => JSON.stringify(record),
  }));
  await openFiles({ target: { matches: () => true, isConnected: true, files, nextElementSibling: output } });
  assert.match(output.innerHTML, /1 same · 1 different · 14 unknown/);
  assert.match(output.innerHTML, /Provisional Di2/);
  assert.doesNotMatch(output.innerHTML, /data-trial|data-save-backup|firmware/);
  for (const invalid of [{}, { serial: "private" }, { "Rear position": "13" }, { "Front position": 1 },
    { "Active shift mode": "S3" }, { "Battery charge": "101%" }, { "Rear adjustment": "19" },
    { "Rear adjustment range": "-1 to 18" }, { Chainrings: null }, before.readings]) {
    assert.throws(() => parseFile(JSON.stringify({ ...direct, readings: invalid })));
  }
  assert.throws(() => parseFile(JSON.stringify({ ...direct, capturedAt: undefined })));
  assert.throws(() => parseFile(JSON.stringify({ ...direct, source: before.source })));
});

test("provisional adjustment and interval readings never imply a verified limit", () => {
  const [before] = pair();
  const read = readings => parseFile(JSON.stringify({ ...before, source: "Di2 settings", readings }));
  const direct = read({ "Front adjustment": "0", "Rear adjustment": "-2", Interval: "Normal",
    "Multi-shift mask": "3", "Multi-shift limits": "2 / 3", Wireless: "ANT/Bluetooth LE" });
  assert.match(observationTable([before, direct]), /4 same · 0 different · 12 unknown/);
  assert.throws(() => makeBackup([before, direct]));
  for (const bad of [{ "Multi-shift limits": "2 / 4" }, { "Multi-shift mask": "16" },
    { Interval: "Off" }, { "Front adjustment": "-19" }, { Limit: "2 gears" }]) {
    assert.throws(() => read(bad));
  }
});

test("earlier setup files show raw battery tags and cannot imply a Cyclist match", () => {
  const [before, after] = pair();
  const read = readings => parseFile(JSON.stringify({ ...after, source: "Di2 settings", readings }));
  const old = read({ "Battery charge": "80%", "Battery capacity": "50%" });
  const current = read({ "Battery 26 10": "80", "Battery 26 40": "50" });
  assert.deepEqual(old, current);
  const html = observationTable([before, old]);
  assert.match(html, /No shared readings to compare/);
  assert.match(html, /Battery tags show raw values/);
  assert.doesNotMatch(html, /Battery charge|Battery capacity|80%|50%/);
  assert.match(observationTable([old, current]), /2 same · 0 different · 14 unknown/);
  assert.throws(() => read({ "Battery charge": "80%", "Battery 26 10": "70" }));
  assert.throws(() => read({ "Battery capacity": "50" }));
  assert.throws(() => read({ "Battery 26 40": "101" }));
});

test("live paddles compare only four functions and cannot form a backup", () => {
  const [before, second] = pair();
  const readings = { "Left X": "Front next", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up" };
  const live = { ...second, source: "Live paddles", readings };
  const parsed = parseFile(JSON.stringify(live));
  const html = observationTable([before, parsed]);
  assert.match(html, /3 same · 1 different · 0 unknown/);
  assert.doesNotMatch(html, /RD-R7150|Chainrings/);
  assert.equal(backupActions([before, parsed]), "");
  assert.throws(() => makeBackup([before, parsed]));
  for (const invalid of [{ ...readings, "Left X": null }, { ...readings, Limit: "2 gears" }, before.readings]) {
    assert.throws(() => parseFile(JSON.stringify({ ...live, readings: invalid })));
  }
  assert.throws(() => parseFile(JSON.stringify({ ...live, capturedAt: undefined })));
});

test("a paddle check between matching Cyclist readings shows all three stages", () => {
  const [before, after] = pair();
  const saved = makeBackup([after, before]);
  const live = { ...before, source: "Live paddles", capturedAt: "2027-01-01T11:00:00Z",
    readings: { "Left X": "Front next", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up" } };
  const trial = reviewTrial([live, saved]);
  assert.deepEqual(trial.changed, ["Left X"]);
  assert.deepEqual(trial.rows[0].values, ["Front up", "Front next", "Front up"]);
  const html = trialReview(trial);
  assert.match(html, /All 23 Cyclist fields matched on recheck/);
  assert.doesNotMatch(html, /data-save-backup|data-proposal|data-trial|No settings were written/);
  for (const time of [before.capturedAt, after.capturedAt, "2027-01-01T13:00:00Z"]) {
    assert.equal(reviewTrial([saved, { ...live, capturedAt: time }]), null);
  }
});

test("a later recheck accounts for other changes, missing values and chronology", () => {
  const saved = makeBackup(pair());
  const before = baseline(saved);
  const live = { ...before, source: "Live paddles", capturedAt: "2027-01-01T13:00:00Z",
    readings: { "Left X": "Front next", "Left Y": "Front up", "Right X": "Rear down", "Right Y": "Rear up" } };
  const after = { ...before, capturedAt: "2027-01-01T14:00:00Z",
    readings: { ...before.readings, "Left X": "Front next", "Left Y": null, "RD-R7150": "4.4.1" } };
  const trial = reviewTrial([after, saved, live]);
  assert.deepEqual(trial.changed, ["Left X", "Left Y"]);
  const html = trialReview(trial);
  assert.match(html, /Original Front up · Recheck Front next/);
  assert.match(html, /Original 4.4.0 · Recheck 4.4.1/);
  assert.match(html, /Missing on recheck · Left Y/);
  assert.doesNotMatch(html, /All 23/);
  for (const bad of [before, live, saved, { ...after, source: "Cyclist notes" },
    { ...after, capturedAt: undefined }, { ...after, capturedAt: live.capturedAt }]) {
    assert.throws(() => reviewTrial([saved, live, bad]));
  }
  assert.throws(() => reviewTrial([saved, { ...live, capturedAt: before.capturedAt }, after]));
  assert.throws(() => reviewTrial([before, live, after]));
});

test("button recovery requires a later, complete Cyclist reading with just one change", () => {
  const saved = makeBackup(pair());
  const before = baseline(saved);
  const later = { ...before, capturedAt: "2027-01-01T14:00:00Z" };
  const after = { ...later, readings: { ...later.readings, "Left X": "Front next" } };
  const buttons = { "Left X": "Front next", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up" };
  const live = { ...later, source: "Live paddles", capturedAt: "2027-01-01T13:00:00Z", readings: buttons };
  const restore = /select Front shift up in Cyclist/;
  for (const [button, label] of [["Left X", "Front shift up"], ["Left Y", "Front shift down"],
    ["Right X", "Rear shift down"], ["Right Y", "Rear shift up"]]) {
    const changed = { ...later, readings: { ...later.readings, [button]: "RD function" } };
    const recovery = buttonRecovery(saved, changed);
    assert.ok(recovery.includes("Only " + button + " differs"));
    assert.ok(recovery.includes("select " + label + " in Cyclist"));
  }
  assert.match(backupPanel(saved, after, proposals(before)), restore);
  assert.match(trialReview(reviewTrial([saved, live, after])), restore);
  assert.match(buttonRecovery(saved, later), /All 23/);
  assert.match(buttonRecovery(saved, { ...after, readings: buttons }), /other three buttons match/);
  assert.match(buttonRecovery(saved, { ...after, readings: { ...buttons, "Left X": "Front up" } }), /All four buttons match/);
  assert.match(buttonRecovery(saved, { ...after, readings: { ...buttons, "Left Y": null } }), /Read all four/);
  for (const change of [{ "Left Y": "Front up" }, { "Right X": "Rear up" }, { Limit: "2 gears" },
    { "Left X": "RD function", "Right X": "D-FLY 1" }, { "ST-R7170-L": "4.3.1" }, { "Right Y": "Rear down", Limit: null }]) {
    assert.match(buttonRecovery(saved, { ...after, readings: { ...after.readings, ...change } }), /Review every difference/);
  }
  for (const capturedAt of [undefined, before.capturedAt, "2027-01-01T09:00:00Z"]) {
    assert.match(buttonRecovery(saved, { ...after, capturedAt }), /timestamped backup/);
  }
  for (const other of [live, undefined, { ...after, source: "Cyclist notes" }]) {
    assert.equal(buttonRecovery(saved, other), null);
  }
  const unexpected = { ...live, readings: { ...buttons, "Right Y": "Rear down" } };
  assert.match(trialReview(reviewTrial([saved, unexpected, after])), /buttons and recheck disagree/);
  const legacy = pair();
  delete legacy[0].capturedAt;
  assert.match(buttonRecovery({ observations: legacy }, after), /timestamped backup/);
});

test("recovery takes the original from the backup and checks the tested firmware", () => {
  const records = pair();
  for (const record of records) record.readings["Left X"] = "Front next";
  const after = { ...pair()[0], capturedAt: "2027-01-01T14:00:00Z" };
  assert.match(buttonRecovery(makeBackup(records), after), /select Front Shift Next in Cyclist/);
  for (const record of [...records, after]) record.readings["RD-R7150"] = "4.5.0";
  assert.equal(buttonRecovery(makeBackup(records), after), null);
});

test("a partial backup reopens only with two distinct, matching screen records", () => {
  const [a, b] = pair();
  const saved = makeBackup([b, a]);
  const reopened = parseFile(JSON.stringify(saved));
  assert.deepEqual(reopened, saved);
  assert.deepEqual(baseline(reopened), b);
  assert.ok(reopened.missing.includes("Active shift mode"));
  assert.throws(() => makeBackup([a, a]));
  assert.throws(() => makeBackup([a, { ...b, source: "Cyclist notes" }]));
  assert.throws(() => makeBackup([a, { ...b, capturedAt: "2027-01-02T10:00:00Z" }]));
  assert.throws(() => parseFile(JSON.stringify({ ...saved, missing: [] })));
  assert.throws(() => parseFile(JSON.stringify({ ...saved, name: "private" })));
  for (const [field, value] of [["Limit", null], ["Left X", "Rear up"], ["RD-R7150", "4.3.1"]]) {
    const changed = structuredClone(saved);
    changed.observations[0].readings[field] = value;
    assert.throws(() => parseFile(JSON.stringify(changed)));
  }
  for (const record of saved.observations) record.readings["S2 up"] = "34×18 → 50×21";
  assert.throws(() => parseFile(JSON.stringify(saved)));
});

test("a valid tooth count cannot hide a reversed S2 ratio", () => {
  for (const [field, point] of [["S2 up", "34×11 → 50×34"], ["S2 down", "50×34 → 34×11"]]) {
    const records = pair();
    for (const record of records) record.readings[field] = point;
    assert.throws(() => makeBackup(records), /shift points/);
  }
});

test("a late file read cannot replace a newer selection", async () => {
  const output = { replaceChildren() {}, innerHTML: "current" };
  const target = { matches: () => true, isConnected: true, nextElementSibling: output,
    files: [{ size: 12, text: async () => JSON.stringify(pair()[0]) }] };
  const pending = openFiles({ target });
  target.files = [];
  await pending;
  assert.equal(output.innerHTML, "current");
});

test("a legacy backup still opens but cannot establish a same-day order", () => {
  const [a, b] = pair();
  const original = makeBackup([a, b]);
  delete a.capturedAt;
  assert.throws(() => makeBackup([a, b]), /capture times/);
  for (const records of [[a, b], [b, a]]) {
    const saved = parseFile(JSON.stringify({ ...original, observations: records }));
    const before = baseline(saved);
    const later = { ...b, capturedAt: "2027-01-01T13:00:00Z" };
    assert.match(checkChange(before, proposals(before)[0], later).result, /not newer/);
  }
});

test("rehearsals stay within the visible settings and adjust one step at a time", () => {
  const [before] = pair();
  const choices = field => proposals(before).filter(p => p.field === field).map(p => p.value);
  assert.deepEqual(choices("Front adjustment"), ["-1", "1"]);
  assert.deepEqual(choices("Rear adjustment"), ["-3", "-1"]);
  assert.deepEqual(choices("Interval"), ["Very slow", "Slow", "Fast", "Very fast"]);
  for (const slot of ["S1", "S2"]) assert.deepEqual(choices(slot + " interval"), ["Very slow", "Slow"]);
  for (const proposal of proposals(before)) {
    const copy = rehearse(before, proposal);
    const after = observation(copy.readings, "2027-01-02");
    assert.equal(after.readings[proposal.field], proposal.value);
    const drivetrain = ["Chainrings", "Cassette"].includes(proposal.field);
    assert.equal(checkChange(before, proposal, after).result,
      drivetrain ? "Drivetrain and S2 previews match the proposal" : "Only the proposed value changed");
  }
  Object.assign(before.readings, { "Multi-shift": "Off", "Front adjustment": "18",
    "Rear adjustment": "-18", "Left X": "Front next" });
  assert.equal(choices("Left X").length, 9);
  assert.ok(!choices("Left X").includes("Front next"));
  assert.deepEqual(choices("Front adjustment"), ["17"]);
  assert.deepEqual(choices("Rear adjustment"), ["-17"]);
  assert.deepEqual(choices("Limit"), []);
  assert.deepEqual(choices("Interval"), []);
  for (const mode of ["ANT", "Bluetooth LE", "Off"]) {
    const after = observation({ ...before.readings, Wireless: mode }, "2027-01-02");
    assert.equal(checkChange(before, proposals(before)[0], after).result, "Other values changed");
  }
  assert.throws(() => observation({ Wireless: "Invalid" }));
});

test("all four paddles can rehearse any other picker function on a copy", () => {
  const saved = makeBackup(pair());
  const before = baseline(saved);
  const changes = proposals(before);
  for (const field of ["Left X", "Left Y", "Right X", "Right Y"]) {
    const labels = changes.filter(p => p.field === field).map(p => p.value);
    assert.equal(new Set(labels).size, 9);
    assert.ok(!labels.includes(before.readings[field]));
    assert.ok(labels.includes("D-FLY 4"));
    assert.ok(labels.includes("RD function"));
    assert.throws(() => checkChange(before, { field, value: "Nothing" }, before));
  }
  const different = observation({ ...before.readings, "Right Y": "D-FLY 2" }, "2027-01-02");
  assert.equal(checkChange(before, { field: "Right Y", value: "D-FLY 2" }, different).result,
    "Only the proposed value changed");
  assert.match(backupPanel(saved, null, changes), /value="Right Y"/);
});

test("rehearsal and readback check the target and every other field", () => {
  const [old, before] = pair();
  const after = changes => observation({ ...before.readings, ...changes }, "2027-01-02");
  const change = { field: "Left X", value: "Front next" };
  assert.deepEqual(proposals(before)[0], change);
  assert.equal(checkChange(before, change, after({})).result, "Original values");
  assert.match(checkChange(before, change, old).result, /not newer/);
  const reading = after({ "Left X": "Front next" });
  assert.throws(() => checkChange(before, change, { ...reading, source: "Cyclist notes" }));
  assert.deepEqual(checkChange(before, change, reading), {
    original: "Front up", observed: "Front next", result: "Only the proposed value changed",
  });
  assert.equal(checkChange(before, change, after({ "Left X": "Rear up" })).result, "Unexpected value");
  assert.equal(checkChange(before, change, after({ "Left X": "Front next", "Left Y": null })).result, "Incomplete reading");
  const limit = { field: "Limit", value: "2 gears" };
  assert.equal(checkChange(before, limit, after({ Limit: "2 gears", Interval: "Fast" })).result, "Other values changed");
  assert.throws(() => checkChange(before, { field: "Wireless", value: "Invalid" }, reading));
  assert.equal(before.readings["Left X"], "Front up");
});

test("all 18 settings have offline previews and drivetrain changes preserve rear positions", () => {
  const saved = makeBackup(pair());
  const before = baseline(saved);
  const choices = proposals(before);
  assert.equal(new Set(choices.map(c => c.field)).size, 18);
  const options = field => choices.filter(c => c.field === field).map(c => c.value);
  assert.deepEqual(options("S1 front up"), ["Rear down 0", "Rear down 1", "Rear down 3", "Rear down 4"]);
  assert.deepEqual(options("S1 front down"), ["Rear up 0", "Rear up 1", "Rear up 3", "Rear up 4"]);
  assert.deepEqual(options("Wireless"), ["ANT", "Bluetooth LE", "Off"]);
  assert.deepEqual(options("Multi-shift"), ["Off"]);
  const change = { field: "Cassette", value: "11 - 36T" };
  const copy = rehearse(before, change);
  assert.equal(copy.readings["S2 up"], "34×17 → 50×21");
  assert.equal(copy.readings["S2 down"], "50×32 → 34×24");
  copy.readings["S2 down"] = before.readings["S2 down"];
  assert.doesNotMatch(checkChange(before, change, copy).result, /match the proposal/);
  const rings = rehearse(before, { field: "Chainrings", value: "52 - 36T" });
  assert.equal(rings.readings["S2 up"], "36×17 → 52×21");
  assert.equal(rings.readings["S2 down"], "52×30 → 36×24");
  for (const value of ["34×11 → 50×34", "34×15 → 50×30", "34×17 → 50×27"]) {
    assert.throws(() => rehearse(before, { field: "S2 up", value }));
  }
  const off = { field: "Multi-shift", value: "Off" };
  const partial = rehearse(before, off);
  delete partial.readings.Limit;
  delete partial.readings.Interval;
  assert.equal(checkChange(before, off, partial).result, "Incomplete reading");
  assert.deepEqual(saved, makeBackup(pair()));
});

test("restore review checks both later readings and exposes missing or unrelated changes", () => {
  const saved = makeBackup(pair().reverse());
  const before = baseline(saved);
  const first = { ...before, capturedAt: "2027-01-01T13:00:00Z",
    readings: { ...before.readings, "Left X": "Front next" } };
  const final = { ...before, capturedAt: "2027-01-01T14:00:00Z" };
  const records = reviewPair([final, saved, first]);
  assert.deepEqual(records, [before, first, final]);
  const html = pairReview(records);
  assert.match(html, /22 of 23 match the backup.*Different · Left X/);
  assert.match(html, /Recheck · 23 of 23 match/);
  assert.doesNotMatch(html, /data-trial|data-save-backup/);
  first.readings.Wireless = "Off";
  final.readings = { ...before.readings, "Left Y": null, "RD-R7150": "4.5.0" };
  const drift = pairReview(reviewPair([first, final, saved]));
  assert.match(drift, /Different · Left X, Wireless/);
  assert.match(drift, /Recheck · 21 of 23 match.*Different · RD-R7150.*Missing · 1/);
  for (const bad of [before, first, { ...final, capturedAt: undefined }, { ...final, source: "Cyclist notes" },
    { ...final, source: "Di2 settings" }, saved]) {
    assert.throws(() => reviewPair([first, bad, saved]));
  }
  assert.throws(() => reviewPair([first, final, before]));
  assert.throws(() => compareObservations(records));
});

test("setup review counts repeatability separately from matching the Cyclist backup", () => {
  const saved = makeBackup(pair());
  const first = { ...pair()[0], source: "Di2 settings", readings: { "Active shift mode": "Manual" } };
  const later = { ...first, capturedAt: "2027-01-01T11:00:00Z" };
  const report = () => pairReview(reviewPair([later, first, saved]));
  assert.match(report(), /1 of 16 Di2 fields agree/);
  assert.match(report(), /0 of 6 match the backup.*Missing · 6/);
  later.readings = { ...first.readings, Wireless: "Off", Interval: "Normal" };
  assert.match(report(), /Setup 2 · 1 of 6 match.*Different · Wireless.*Missing · 4/);
  assert.doesNotMatch(report(), /data-trial|data-save-backup/);
  assert.throws(() => reviewPair([first, first, saved]));
});

test("rear unit replies preserve independent limits and compare four visible values", async () => {
  const saved = makeBackup(pair());
  const readings = { Interval: "Normal", Cassette: "11 - 34T", "Rear adjustment": "-2",
    "Multi-shift mask": "9", "Multi-shift limits": "No limit / 2", Wireless: "ANT/Bluetooth LE" };
  const [a, b] = pair().map(o => ({ ...o, source: "Di2 unit replies", readings: { ...readings } }));
  const parse = file => parseFile(JSON.stringify(file));
  assert.match(observationTable([parse(a)]), /6 of 8 readings available/);
  const control = { "Gear control front 1": "Max 10 / substitute 2", "Gear control front 2": "Max FF / substitute 0" };
  assert.match(observationTable([parse({ ...a, readings: { ...readings, ...control } })]), /8 of 8 readings available/);
  assert.throws(() => parse({ ...a, readings: { "Gear control front 2": "Max 10 / substitute 2" } }));
  assert.throws(() => makeBackup([a, b]));
  assert.throws(() => parse({ ...a, source: "Di2 settings" }));
  assert.throws(() => parse({ ...a, capturedAt: undefined }));
  for (const extra of [{ "Front adjustment": "0" }, { "Battery 26 10": "40" }, { "Multi-shift limits": "1 / 2" }]) {
    assert.throws(() => parse({ ...a, readings: { ...readings, ...extra } }));
  }
  const output = { replaceChildren() {} };
  const files = [b, saved, a].map(o => ({ size: 1024, text: async () => JSON.stringify(o) }));
  await openFiles({ target: { matches: () => true, isConnected: true, files, nextElementSibling: output } });
  assert.match(output.innerHTML, /4 of 4 match/);
  assert.match(output.innerHTML, /Up is No limit and down is 2/);
  assert.doesNotMatch(output.innerHTML, /data-save-backup|data-trial/);
  b.readings["Multi-shift limits"] = "No limit / 3";
  assert.match(pairReview(reviewPair([saved, a, b])), /differ or are incomplete/);
  a.readings["Multi-shift limits"] = b.readings["Multi-shift limits"] = "2 / 3";
  assert.match(pairReview(reviewPair([saved, b, a])), /up limit differs from Cyclist/);
  delete b.readings.Interval;
  assert.match(observationTable([a, b]), /differ or are incomplete/);
});

test("operation backups require distinct later checks and revalidate every saved group", async () => {
  const { operations, operationRows } = await import("./backup.js");
  const { operationPanel } = await import("./views.js");
  const saved = makeBackup(pair());
  const sample = hour => ({ ...pair()[0], source: "Di2 unit replies", capturedAt: `2027-01-01T${hour}:00:00Z`,
    readings: { Interval: "Normal", Cassette: "11 - 34T", "Rear adjustment": "-2", "Multi-shift mask": "9",
      "Multi-shift limits": "No limit / 2", Wireless: "ANT/Bluetooth LE",
      "Gear control front 1": "Max 10 / substitute 2", "Gear control front 2": "Max FF / substitute 0" } });
  const a = sample(13), b = sample(14);
  const groups = operations([b, saved, a]);
  assert.equal(groups.length, 4);
  assert.deepEqual(operations([saved, a, a]), []);
  assert.deepEqual(operations([saved, sample(11), b]), []);
  const multi = parseFile(JSON.stringify(groups[0]));
  assert.match(operationPanel(multi, sample(15)), /Every listed value/);
  assert.throws(() => operationRows(multi, b));
  const later = sample(16);
  delete later.readings["Multi-shift limits"];
  assert.match(operationPanel(multi, later), /missing/);
  b.readings["Multi-shift limits"] = "No limit / 3";
  assert.equal(operations([saved, a, b]).length, 3);
  assert.throws(() => parseFile(JSON.stringify(groups[0])));
  a.readings["Multi-shift limits"] = b.readings["Multi-shift limits"] = "2 / 3";
  assert.equal(operations([a, b, saved]).length, 3);
  assert.throws(() => parseFile(JSON.stringify({ ...groups[1], extra: 1 })));
  const live = [a, b].map(r => ({ ...r, source: "Live paddles", readings: {
    "Left X": "Front up", "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up" } }));
  const [paddles] = operations([saved, ...live]);
  assert.equal(operationRows(parseFile(JSON.stringify(paddles))).length, 4);
  live[1].readings["Left X"] = "Front next";
  assert.throws(() => parseFile(JSON.stringify(paddles)));
});

test("profile edits are scoped, reversible and escaped", async () => {
  const { profileEdit, profileLabel } = await import("./demo.js");
  const s = demo("S1");
  s.tab = "settings";
  s.detail = "modes";
  assert.equal(profileEdit(s, "copy", "1"), null);
  s.changes[storageKey(s, "frontDown")] = "4";
  s.changes = profileEdit(s, "rename", "<img src=x>").after;
  assert.doesNotMatch(app(s), /<img src=x>/);
  assert.equal(profileLabel(s, "1"), "1 · <img src=x>");
  const copy = profileEdit(s, "copy", "2");
  s.changes = copy.after;
  assert.equal(valueOf(s, "frontDown", "S2"), "4");
  assert.equal(valueOf(s, "type", "S2"), "semiSynchronized");
  s.changes = copy.before;
  assert.equal(valueOf(s, "type", "S2"), "synchronized");
  s.changes = profileEdit(s, "reset").after;
  assert.equal(profileLabel(s, "1"), "Profile 1");
  assert.equal(valueOf(s, "frontDown"), "2");
});

test("duplicate warnings identify both buttons without guessing a prohibition", () => {
  const s = demo();
  s.tab = "settings";
  s.detail = "buttons";
  s.search = "frontNext";
  s.link.snapshot.demoProfile.examples.buttons = {
    leftX: "frontNext", leftY: "frontDown", rightX: "frontNext", rightY: "rearUp",
  };
  assert.match(app(s), /Shared function · Front shift next on Left X and Right X/);
  assert.match(app(s), /Left X, Right X/);
  s.pending = { key: "leftY", from: "frontDown", to: "frontNext" };
  assert.match(app(s), /Also assigned to Left X and Right X/);
});

test("gear visits skip stale reports and keep battery and packet history separate", async () => {
  const { sessionStats } = await import("./readings.js");
  const update = sessionStats();
  const first = { rear: { count: 12, number: 2 }, unverifiedFront: { count: 2, number: 1 }, battery: 60 };
  update(first);
  update({ ...first, battery: 59 });
  update({ ...first, rear: { count: 12, number: 3 }, problem: "invalidLength", battery: 59 });
  update({ ...first, unverifiedFront: null, battery: 59 });
  const stats = update({ ...first, unverifiedFront: { count: 2, number: 2 }, battery: 59 });
  assert.deepEqual(stats.visits.map(row => row.reduce((a, b) => a + b)), [1, 1]);
  assert.deepEqual(stats.levels, [59, 60]);
  assert.deepEqual(stats.warnings, ["invalidLength"]);
  const html = app(real(first, { stats }));
  assert.match(html, /Packet warnings · Length/);
  assert.match(html, /stored faults/);
});

test("maintenance files keep reported faults separate and reject identifiers and bad percentages", async () => {
  const { maintenanceFormat, maintenanceView, validateMaintenance } = await import("./maintenance.js");
  const usage = { top: 50, low: 50, rear: [0, 0, 0, 0, 10, 20, 40, 20, 10, 0, 0, 0] };
  const date = "2027-01-01";
  const record = { format: maintenanceFormat, usage, date, faults: [{ date, code: "W123" }] };
  assert.match(maintenanceView(record), /Gear 7/);
  assert.match(maintenanceView(record), /W123/);
  assert.throws(() => parseFile(JSON.stringify(record)));
  for (const bad of [{ serial: 1 }, { date: "2027-02-29" }, { faults: [{ date, code: "<img>" }] },
    { usage: { ...usage, low: 25 } }, { usage: { ...usage, rear: Array(12).fill(0) } },
    { usage: { ...usage, rear: [100] } }]) {
    assert.throws(() => validateMaintenance({ ...record, ...bad }));
  }
});

test("demo buttons load after one press on each paired shifter", () => {
  const s = real({ rear: { number: 7, count: 12 } }, { demo: true, tab: "settings", detail: "buttons", pressed: [] });
  s.link.snapshot.demoProfile = { examples: { buttons: { leftX: "frontUp", leftY: "frontDown", rightX: "rearDown", rightY: "rearUp" }, activeMode: "manual" },
    settings: { chainrings: [50, 34], adjustment: { rear: 0, front: 0 } } };
  assert.match(app(s), /Press one paddle on each shifter/);
  assert.doesNotMatch(app(s), /<select/);
  assert.match(app({ ...s, detail: null }), /Press each shifter to load/);
  s.pressed = ["left"];
  assert.match(app(s), /Now press one paddle on the right shifter/);
  assert.match(app(s), /data-key="left" disabled/);
  assert.match(app({ ...s, changes: { rightPair: "removed" } }), /<select/);
  s.pressed = ["left", "right"];
  assert.match(app(s), /<select/);
  s.pending = { key: "leftX", from: "frontUp", to: "frontNext", hold: true, holding: true };
  assert.match(app(s), /Hold one left paddle/);
});

test("the start screen guides a real change through both shifters", () => {
  const html = start({ support: "available", link: { status: "idle", issue: null } });
  assert.match(html, /press one paddle on the left shifter and one on the right/);
  assert.match(html, /hold a paddle on the shifter you changed/);
});

test("firmware planning keeps hardware variants separate and never offers a downgrade", async () => {
  const { updateReview } = await import("./updates.js");
  const backup = makeBackup(pair());
  const file = (family, version) => ({ family, version, size: 1024, sha256: "a".repeat(64) });
  const inventory = { format: "ritzel-firmware-inventory-v1", cyclist: "5.4.8",
    files: [file("RDR7150-D", "4.4.0"), file("3RDR7150-D", "4.4.0"), file("STR7170", "4.3.0")] };
  const { rows } = updateReview([inventory, backup]);
  assert.match(rows[0].status, /Multiple variants/);
  assert.equal(rows[0].plan, null);
  const lever = rows.find(row => row.model === "ST-R7170-L");
  assert.match(lever.status, /Wired.*absent/);
  assert.equal(lever.plan.target, "4.4.0");
  assert.deepEqual(Object.keys(lever.plan), ["format", "model", "target", "backup"]);
  for (const r of backup.observations) r.readings["RD-R7150"] = "4.10.0";
  assert.equal(updateReview([backup]).rows[0].plan, null);
  for (const bad of [file("other", "4.4.0"), file("STR7170", "4.3.0"), file("STR7170", "4.1.1.0"),
    { ...file("STR7170", "4.4.0"), payload: "anything" }]) {
    assert.throws(() => updateReview([backup, { ...inventory, files: [...inventory.files, bad] }]));
  }
});

test("firmware verification requires a later reading and reports every side effect", async () => {
  const { updateReview } = await import("./updates.js");
  const backup = makeBackup(pair());
  const plan = updateReview([backup]).rows.find(row => row.model === "ST-R7170-L").plan;
  const after = pair()[1];
  assert.throws(() => updateReview([plan, after]));
  after.capturedAt = "2027-01-01T14:00:00Z";
  assert.equal(updateReview([plan, after]).actual, "4.3.0");
  after.readings[plan.model] = plan.target;
  assert.deepEqual(updateReview([after, plan]).differences, []);
  after.readings["Left X"] = "Front next";
  delete after.readings["ST-R7170-R"];
  assert.deepEqual(updateReview([plan, after]).differences.map(r => r.status).sort(), ["Different", "Unknown"]);
  for (const bad of [{ target: "4.1.0" }, { model: "ST-R7170" }, { payload: 1 }]) {
    assert.throws(() => updateReview([{ ...plan, ...bad }, after]));
  }
  assert.throws(() => updateReview([plan, { ...after, source: "Cyclist notes" }]));
  assert.throws(() => updateReview([backup, backup]));
});

test("the SM-PCE02 chooser filters by both identifiers and never opens a device", async () => {
  const { checkAdapter } = await import("./wired.js");
  let forgotten = 0;
  const ids = { vendorId: 0x1e44, productId: 0x7151 };
  const serialIds = { usbVendorId: ids.vendorId, usbProductId: ids.productId };
  const device = {
    ...ids, getInfo: () => serialIds,
    get serialNumber() { throw new Error(); },
    open() { throw new Error(); },
    forget() { forgotten++; },
  };
  const api = {
    serial: { requestPort({ filters }) { assert.deepEqual(filters, [serialIds]); return device; } },
    usb: { requestDevice({ filters }) { assert.deepEqual(filters, [ids]); return device; } },
  };
  for (const route of ["usb", "serial"]) assert.match(await checkAdapter(api, route), /identifiers match/);
  device.productId++;
  device.getInfo = () => ({ ...serialIds, usbVendorId: 0 });
  for (const route of ["usb", "serial"]) assert.match(await checkAdapter(api, route), /Could not confirm/);
  assert.equal(forgotten, 4);
  delete device.forget;
  assert.match(await checkAdapter(api, "usb"), /Clear the adapter permission/);
  api.serial.requestPort = () => { throw new DOMException("private", "NotFoundError"); };
  assert.equal(await checkAdapter(api, "serial"), "No adapter selected.");
  assert.match(await checkAdapter({}, "serial"), /unavailable/);
});

async function imageSample(minor, compress = false, change = () => {}) {
  const { createHash } = await import("node:crypto");
  const { deflateRawSync } = await import("node:zlib");
  const bytes = Buffer.alloc(512 + minor);
  bytes[16] = 0x40 + minor;
  bytes.writeUInt32LE(bytes.length, 24);
  bytes.set([45, 1, 4, 1, 5, 0, 4], 40);
  change(bytes);
  const member = compress ? deflateRawSync(bytes) : bytes;
  const file = {
    family: "STR7170", version: "4." + minor + ".0", size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    series: 45, unit: 1, dcas: 4, generation: 1, required: "5.0.4",
    offset: 100, compressed: member.length, method: compress ? 8 : 0,
  };
  return [{ format: "ritzel-firmware-inventory-v2", cyclist: "5.4.8", files: [file] },
    new Blob([Buffer.alloc(100), member])];
}

test("rehearse a single lever with different sized stored and deflated images", async () => {
  const { stageImage, rehearseImages } = await import("./images.js");
  const review = { model: "ST-R7170-L", original: "4.2.0", target: "4.4.0" };
  const before = await stageImage(review.model, review.original, ...await imageSample(2));
  const after = await stageImage(review.model, review.target, ...await imageSample(4, true));
  const saved = before.bytes.slice();
  await rehearseImages(review, before, after);
  assert.deepEqual(before.bytes, saved);
  for (const change of [{ original: "4.4.0" }, { target: "4.1.0" }, { model: "RD-R7150" }]) {
    await assert.rejects(rehearseImages({ ...review, ...change }, before, after));
  }
  after.bytes[101] ^= 1;
  await assert.rejects(rehearseImages(review, before, after));
  assert.deepEqual(before.bytes, saved);
});

test("reject ambiguous, malformed, oversized or altered firmware before staging", async () => {
  const { stageImage } = await import("./images.js");
  const [inventory, apk] = await imageSample(4, true);
  const [file] = inventory.files;
  const stage = (...args) => stageImage("ST-R7170-L", "4.4.0", ...args);
  for (const diff of [{ required: "5.5.0" }, { series: 37 }, { generation: 3 }, { offset: -1 }, { compressed: 0 }, { method: 7 },
    { size: 50 }, { size: 2097153 }, { sha256: "0".repeat(64) }, { payload: "no" }, { version: "4.3.0" }]) {
    await assert.rejects(stage({ ...inventory, files: [{ ...file, ...diff }] }, apk));
  }
  await assert.rejects(stage(inventory, apk.slice(0, -1)));
  await assert.rejects(stage({ ...inventory, files: [file, file] }, apk));
  for (const index of [16, 17, 18, 24, 27, 40, 41, 42, 43, 44, 45, 46]) {
    await assert.rejects(stage(...await imageSample(4, true, bytes => { bytes[index] ^= 1; })));
  }
  const rear = { ...file, family: "RDR7150-D", unit: 4 };
  const other = { ...rear, family: "3RDR7150-D", generation: 3 };
  const ambiguous = { ...inventory, files: [rear, other] };
  await assert.rejects(stageImage("RD-R7150", "4.4.0", ambiguous, apk));
});

test("USB routes distinguish a wired network from a single shifter and check the exact offer", async () => {
  const { updateRoutes, compareOffer, compareReadback } = await import("./wired.js");
  const review = { model: "ST-R7170-L", original: "4.3.0", target: "4.4.0" };
  assert.match(compareReadback(review, review.model, review.target), /still need verification/);
  assert.match(compareReadback(review, review.model, review.original), /mismatch/);
  assert.match(compareReadback(review, "ST-R7170-R", review.target), /Wrong component/);
  const routes = updateRoutes(review.model);
  assert.match(routes.get("USB · single lever"), /single unit/);
  assert.match(routes.get("USB · bike network"), /network/);
  assert.match(routes.get("Cyclist · junction"), /EW-JC304/);
  assert.match(routes.get("Cyclist · battery"), /battery/);
  assert.deepEqual([...updateRoutes("BT-DN300").keys()], ["USB · bike network"]);
  assert.throws(() => updateRoutes("unknown"));
  assert.match(compareOffer(review, review.model, review.original, review.target), /values you entered match/);
  for (const fields of [["ST-R7170-R", "4.3.0", "4.4.0"], [review.model, "4.3.1", "4.4.0"],
    [review.model, "4.3.0", "4.2.0"], [review.model, "4.3.0", "4.4.0.0"]]) {
    assert.match(compareOffer(review, ...fields), /^Stop/);
  }
});

test("USB preflight requires both bulk endpoints on the same alternate interface", async () => {
  const { checkAdapter } = await import("./wired.js");
  const input = { direction: "in", type: "bulk" };
  const output = { direction: "out", type: "bulk" };
  const alt = { endpoints: [input, output] };
  const device = {
    vendorId: 0x1e44, productId: 0x7151, forget() {},
    configurations: [{ interfaces: [{ alternates: [alt] }] }],
  };
  const run = () => checkAdapter({ usb: { requestDevice: () => device } }, "usb");
  assert.match(await run(), /bulk input and output/);
  alt.endpoints = [input, { direction: "out", type: "interrupt" }];
  device.configurations[0].interfaces[0].alternates.push({ endpoints: [output] });
  assert.match(await run(), /No paired bulk/);
});

test("loose images check the name, version and header and distinguish unknown origin", async () => {
  const { inspectImage, stageSelection, stageImage } = await import("./images.js");
  const makeFile = (name, apk) => new File([apk.slice(100)], name);
  const [, apk] = await imageSample(4);
  const input = makeFile("STR7170.4.4.0.dat", apk);
  const { file, source } = await stageSelection([input], "ST-R7170-R", "4.4.0");
  assert.equal(file.generation, 1);
  assert.match(file.sha256, /^[0-9a-f]{64}$/);
  assert.match(source, /Origin unverified/);
  await assert.rejects(stageSelection([input], "RD-R7150", "4.4.0"));
  await assert.rejects(stageSelection([input], "ST-R7170-L", "4.3.0"));
  for (const name of ["STR7170.4.5.0.dat", "FDR7150.4.4.0.dat", "STR7170.4.4.0.dat.bak", "../STR7170.4.4.0.dat"]) {
    await assert.rejects(inspectImage(makeFile(name, apk)));
  }
  // An invented hash in a matching inventory cannot replace a known reference image.
  const [inventory, fake] = await imageSample(3);
  await assert.rejects(stageImage("ST-R7170-L", "4.3.0", inventory, fake));
  await assert.rejects(inspectImage(makeFile("STR7170.4.3.0.dat", fake)));
  await assert.rejects(inspectImage({ name: input.name, size: 2097153, arrayBuffer() { assert.fail(); } }));
});

test("folder checks ignore unrelated content and never recurse", async () => {
  const { folderImages } = await import("./images.js");
  const match = { kind: "file", name: "STR7170.4.4.0.dat", getFile: async () => "one" };
  const other = { ...match, name: "personal.txt", getFile() { assert.fail(); } };
  const nested = { ...other, kind: "directory", name: match.name };
  assert.deepEqual(await folderImages([other, nested, match]), ["one"]);
  await assert.rejects(folderImages(Array(33).fill(match)));
});
