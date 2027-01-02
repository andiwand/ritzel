// Illustrative settings and gear changes. This module has no Bluetooth access.
export const cassettes = {
  34: [34, 30, 27, 24, 21, 19, 17, 15, 14, 13, 12, 11],
  36: [36, 32, 28, 24, 21, 19, 17, 15, 14, 13, 12, 11],
};

const functions = {
  frontUp: "Front up", frontDown: "Front down", frontNext: "Front shift next",
  rearUp: "Rear up", rearDown: "Rear down", rd: "RD function",
  fly1: "D-FLY 1", fly2: "D-FLY 2", fly3: "D-FLY 3", fly4: "D-FLY 4",
};
const onOff = { on: "On", off: "Off" };
const options = (values, label = String) => Object.fromEntries(values.map(v => [v, label(v)]));
const offsets = options([0, 1, 2, 3, 4]);
const files = options([1, 2, 3, 4, 5, 6], i => `Profile ${i}`);
const modes = { semiSynchronized: "Semi-synchronized", synchronized: "Synchronized" };
const transitions = {};
for (let from = 1; from <= 12; from++) {
  for (let to = 1; to <= 12; to++) transitions[`${from}-${to}`] = `${from} → ${to}`;
}

export const settings = {
  leftX: { name: "Left X", choices: functions, at: p => p.examples.buttons.leftX },
  leftY: { name: "Left Y", choices: functions, at: p => p.examples.buttons.leftY },
  rightX: { name: "Right X", choices: functions, at: p => p.examples.buttons.rightX },
  rightY: { name: "Right Y", choices: functions, at: p => p.examples.buttons.rightY },
  rings: { name: "Chainrings", choices: { "50-34": "50 / 34", "52-36": "52 / 36", "46-36": "46 / 36" }, at: p => p.settings.chainrings.join("-") },
  cassette: { name: "Cassette", choices: { 34: "11–34", 36: "11–36" }, at: () => "34" },
  mode: { name: "Shift mode", choices: { manual: "Manual", S1: "S1", S2: "S2" }, at: p => p.examples.activeMode },
  S1: { name: "S1 profile", choices: files, at: () => "1" },
  S2: { name: "S2 profile", choices: files, at: () => "2" },
  type: { name: "Shift pattern", choices: modes, at: (p, file) => p.settings.modes[file % 2 ? "S1" : "S2"] },
  frontUp: { name: "Rear steps easier on front up", choices: offsets, at: () => "2" },
  frontDown: { name: "Rear steps harder on front down", choices: offsets, at: () => "2" },
  up: { name: "Small to large · rear gears", choices: transitions, at: () => "8-6" },
  down: { name: "Large to small · rear gears", choices: transitions, at: () => "4-6" },
  interval: { name: "Synchronized shift interval", choices: { normal: "Standard", slow: "Slow", slowest: "Very slow" }, at: () => "normal" },
  control: { name: "Gear position control", choices: onOff, at: () => "off" },
  multi: { name: "Multi-shift", choices: onOff, at: p => p.settings.multiShift ? "on" : "off" },
  speed: { name: "Shift speed", at: p => p.examples.shiftSpeed,
    choices: { slowest: "Very slow", slow: "Slow", normal: "Normal", fast: "Fast", fastest: "Very fast" } },
  limit: { name: "Gears per hold", choices: { 2: "2", 3: "3", all: "No limit" }, at: p => String(p.examples.shiftLimit) },
  leftPair: { name: "Left shifter", choices: { paired: "Paired", removed: "Unpaired" }, at: () => "paired" },
  rightPair: { name: "Right shifter", choices: { paired: "Paired", removed: "Unpaired" }, at: () => "paired" },
  wireless: { name: "Wireless transmission", choices: { both: "ANT + Bluetooth LE", ant: "ANT", ble: "Bluetooth LE", off: "Off" },
    at: () => "both" },
  bikeName: { name: "Bike name", at: () => "Demo bike" },
  rear: { name: "Rear adjustment", at: p => p.settings.adjustment.rear, range: 18 },
  front: { name: "Front adjustment", at: p => p.settings.adjustment.front, range: 18 },
};

export const profile = s => s.demo ? s.link.snapshot?.demoProfile : null;
const fileSettings = new Set(["type", "frontUp", "frontDown", "up", "down", "interval", "control"]);

// Six reusable profiles per tooth combination. S1 and S2 may share a profile.
export function storageKey(s, key, slot) {
  if (key !== "profileName" && !fileSettings.has(key)) return key;
  const file = valueOf(s, slot ?? valueOf(s, "mode"));
  return fileKey(s, file, key);
}

function fileKey(s, file, key) {
  return [valueOf(s, "rings"), valueOf(s, "cassette"), file, key].join("/");
}

export function valueOf(s, key, slot) {
  if (!fileSettings.has(key)) return s.changes[key] ?? settings[key].at(profile(s));
  const active = slot ?? valueOf(s, "mode");
  return s.changes[storageKey(s, key, active)] ?? settings[key].at(profile(s), valueOf(s, active));
}

export function show(key, value) {
  if (key === "bikeName") return value;
  if (settings[key].choices) return settings[key].choices[value];
  return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0";
}

export function ratio(s, large, number) {
  const ring = valueOf(s, "rings").split("-")[large ? 0 : 1];
  return Number(ring) / cassettes[valueOf(s, "cassette")][number - 1];
}

const pair = value => value.split("-").map(Number);

// Keep the preview monotonic and leave room for a return shift.
export function shiftPoints(s, key) {
  const reverse = pair(valueOf(s, key === "up" ? "down" : "up"));
  return availablePoints(key, reverse, pair(valueOf(s, "rings")), cassettes[valueOf(s, "cassette")]);
}

export function availablePoints(key, [reverseFrom, reverseTo], [big, small], cogs) {
  const up = key === "up";
  return Object.entries(transitions).filter(([value]) => {
    const [from, to] = pair(value);
    if ((up ? from : to) > 10) return false;
    const before = (up ? small : big) / cogs[from - 1];
    const after = (up ? big : small) / cogs[to - 1];
    return up ? from > reverseTo && to > reverseFrom && to <= from && after > before
      : from < reverseTo && to < reverseFrom && to >= from && after < before;
  });
}

export function paired(s, key) {
  return valueOf(s, key.startsWith("left") ? "leftPair" : "rightPair") === "paired";
}

// A shifter reports its assignments only after a press.
export const unread = s => ["left", "right"].filter(side => paired(s, side) && !s.pressed.includes(side));

export function preview(s, action) {
  const gear = s.gear ?? s.link.snapshot.rear;
  let { number, large = false } = gear;
  const mode = valueOf(s, "mode");
  const type = mode === "manual" ? mode : valueOf(s, "type");
  if (action === "rearUp" || action === "rearDown") {
    const up = action === "rearUp";
    if (type === "synchronized" && large !== up) {
      const [from, to] = pair(valueOf(s, up ? "up" : "down"));
      if (number === from) return { number: to, count: gear.count, large: up };
    }
    number += up ? 1 : -1;
  } else if (["frontUp", "frontDown", "frontNext"].includes(action)) {
    const next = action === "frontNext" ? !large : action === "frontUp";
    if (next !== large && type === "semiSynchronized") {
      number += next ? -Number(valueOf(s, "frontUp")) : Number(valueOf(s, "frontDown"));
    }
    large = next;
  } else {
    return gear;
  }
  const protect = mode !== "manual" && !large && valueOf(s, "control") === "on";
  const max = protect ? gear.count - 2 : gear.count;
  return { number: Math.max(1, Math.min(max, number)), count: gear.count, large };
}

// Example timings in milliseconds. One click previews a full hold.
export function holdSteps(s, action) {
  const limit = valueOf(s, "multi") === "on" ? valueOf(s, "limit") : 1;
  const delays = { slowest: 800, slow: 600, normal: 420, fast: 280, fastest: 170 };
  const steps = [];
  let gear = s.gear ?? s.link.snapshot.rear;
  const count = limit === "all" ? gear.count * 2 : Number(limit);
  while (steps.length < count) {
    const next = preview({ ...s, gear }, action);
    const front = !!gear.large !== next.large;
    if (gear.number === next.number && !front) break;
    const delay = delays[valueOf(s, front ? "interval" : "speed")];
    steps.push({ gear: next, delay });
    gear = next;
  }
  return steps;
}

export function profileLabel(s, file) {
  const name = s.changes[fileKey(s, file, "profileName")];
  return name ? `${file} · ${name}` : files[file];
}

// Return one reversible edit, even when replacing a profile shared by both modes.
export function profileEdit(s, action, target) {
  if (!profile(s) || valueOf(s, "mode") === "manual") return null;
  const source = valueOf(s, valueOf(s, "mode"));
  const file = action === "copy" ? target : source;
  if (!Object.hasOwn(files, file) || (action === "copy" && source === file)) return null;
  const after = { ...s.changes };
  const path = key => fileKey(s, file, key);
  let title;
  if (action === "rename") {
    const name = target.trim();
    if (!name || name.length > 24) return null;
    after[path("profileName")] = name;
    title = "Rename profile";
  } else if (action === "reset" || action === "copy") {
    if (action === "reset") delete after[path("profileName")];
    for (const key of fileSettings) {
      if (action === "reset") delete after[path(key)];
      else after[path(key)] = valueOf(s, key);
    }
    title = action === "reset" ? "Reset profile" : "Replace profile";
  } else return null;
  const from = profileLabel(s, file);
  const to = action === "copy" ? `Copy of ${profileLabel(s, source)}` :
    action === "reset" ? "Defaults" : target.trim();
  return { title, from, to, before: s.changes, after };
}

export const buttonKeys = ["leftX", "leftY", "rightX", "rightY"];
export function assigned(s, value) {
  return buttonKeys.filter(key => valueOf(s, key) === value).map(key => settings[key].name);
}
