// Offline only. A matching pair covers the visible Cyclist fields, never a full bike restore.
import {
  compareObservations, cyclist, cyclistLabels, isLive, isSettings, isUnitRead, paddles, validateObservation,
} from "./observations.js";
import { availablePoints, cassettes, settings } from "./demo.js";

const format = "ritzel-backup-v1";
const scope = "Cyclist screen values only";
const gaps = ["Active shift mode", "Gear position control", "Separate up and down limits", "Pairing data"];
const intervals = ["Very slow", "Slow", "Normal"];

const teeth = text => text.match(/\d+/g).map(Number);
const sprockets = r => cassettes[teeth(r.Cassette)[1]];

function validProfile(r) {
  const [big, small] = teeth(r.Chainrings);
  const cogs = sprockets(r);
  for (const [direction, from, to] of [["up", small, big], ["down", big, small]]) {
    const [ring, cog, nextRing, nextCog] = teeth(r["S2 " + direction]);
    if (ring !== from || nextRing !== to || !cogs.includes(cog) || !cogs.includes(nextCog)) return false;
    const change = nextRing / nextCog - ring / cog;
    if (direction === "up" ? change <= 0 : change >= 0) return false;
  }
  return true;
}

export function backupIssue(records, reopening = false) {
  if (records.length !== 2) return "Choose two readings to save a backup of the visible fields.";
  if (records.some(r => r.source !== cyclist)) {
    return "Notes are for comparison. Use two Cyclist screen readings to save a backup.";
  }
  const checks = compareObservations(records);
  if (checks.some(c => c.status === "Different")) return "Resolve the differences before saving a backup.";
  if (checks.some(c => c.status === "Unknown")) return "Read the missing fields before saving a backup.";
  const [a, b] = records;
  if (a.date === b.date && a.capturedAt === b.capturedAt) {
    return "These files have the same source and capture time. Use a separate reading.";
  }
  if (!reopening && a.date === b.date && (!a.capturedAt || !b.capturedAt)) {
    return "Both readings need capture times to distinguish sessions on the same day.";
  }
  if (!validProfile(a.readings)) return "The S2 shift points do not fit the selected drivetrain.";
  return null;
}

export function makeBackup(records) {
  const observations = structuredClone(records).map(validateObservation);
  const issue = backupIssue(observations);
  if (issue) throw new Error(issue);
  return { format, scope, missing: [...gaps], observations };
}

export function parseFile(json) {
  const file = JSON.parse(json);
  if (isOperation(file)) {
    if (Object.keys(file).length !== 4 || !Array.isArray(file.samples) || file.samples.length !== 2 ||
        file.backup?.format !== format) throw new Error();
    const backup = parseFile(JSON.stringify(file.backup));
    const samples = file.samples.map(validateObservation);
    const operation = operations([backup, ...samples]).find(item => item.group === file.group);
    if (!operation) throw new Error();
    return operation;
  }
  if (file?.format !== format) return validateObservation(file);
  if (Object.keys(file).length !== 4 || file.scope !== scope || !Array.isArray(file.observations) ||
      JSON.stringify(file.missing) !== JSON.stringify(gaps)) throw new Error();
  file.observations = file.observations.map(validateObservation);
  const issue = backupIssue(file.observations, true);
  if (issue) throw new Error(issue);
  return file;
}

function newer(a, b) {
  if (a.date !== b.date) return a.date > b.date;
  return Boolean(a.capturedAt && b.capturedAt && a.capturedAt > b.capturedAt);
}

export function baseline(backup) {
  const [a, b] = backup.observations;
  // Keep the date alone when we cannot order two readings from the same day.
  if (a.date === b.date && !a.capturedAt) return a;
  return newer(a, b) ? a : b;
}

// Order a pair of saved snapshots independently of the file picker.
export function reviewPair(files) {
  if (files.length !== 3 || files.some(isLive)) return null;
  const backup = files.find(file => file.observations);
  const readings = files.filter(file => !file.observations);
  if (!backup || readings.length !== 2 || readings.some(r => !r.capturedAt)) throw new Error();
  const [first, second] = readings.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  if (first.capturedAt === second.capturedAt ||
      first.source !== second.source || !(first.source === cyclist || isSettings(first))) throw new Error();
  const before = baseline(backup);
  if (!isSettings(first) && (backup.observations.some(r => !r.capturedAt) ||
      before.capturedAt >= first.capturedAt)) throw new Error();
  return [before, first, second];
}

// A backup can itself contain the two Cyclist readings on either side of a live check.
export function reviewTrial(files) {
  const backup = files.find(file => file.observations);
  const live = files.find(isLive);
  const recheck = files.find(file => file.source === cyclist);
  if (files.length === 3 && !(backup && live && recheck)) throw new Error();
  if (!backup || !live) return null;

  const latest = baseline(backup);
  const before = recheck ? latest : backup.observations.find(record => record !== latest);
  const after = recheck ?? latest;
  if (backup.observations.some(record => !record.capturedAt) || !after.capturedAt ||
      !(before.capturedAt < live.capturedAt && live.capturedAt < after.capturedAt)) {
    if (recheck) throw new Error();
    return null;
  }

  const rows = paddles.map(name => ({
    name, values: [before, live, after].map(record => record.readings[name] ?? "Unknown"),
  }));
  const changed = rows.filter(row => row.values[0] !== row.values[1]).map(row => row.name);
  const checks = compareObservations([before, after]);
  const differences = checks.filter(row => row.status === "Different");
  const missing = checks.filter(row => row.status === "Unknown").map(row => row.name);
  const recovery = recheck ? buttonRecovery(backup, after, live) : null;
  return { before, live, after, rows, changed, differences, missing, recovery, total: checks.length };
}

// Restrict recovery advice to the configuration tested with Cyclist.
const trialProfile = {
  "RD-R7150": "4.4.0", "FD-R7150": "4.2.0", "BT-DN300": "4.2.0",
  "ST-R7170-L": "4.3.0", "ST-R7170-R": "4.3.0",
};

const operationFormat = "ritzel-operation-v1";
export const isOperation = file => file?.format === operationFormat;
const rearGroups = {
  "Multi-shift": ["Interval", "Multi-shift mask", "Multi-shift limits"],
  "Rear adjustment": ["Rear adjustment"],
  Wireless: ["Wireless"],
  "Gear position control": ["Cassette", "Gear control front 1", "Gear control front 2"],
};

// Retain both source readings so the checks can be repeated after export.
export function operations(files) {
  const backup = files.find(file => file.observations);
  const samples = files.filter(file => file !== backup);
  if (!backup || samples.length !== 2 || backup.observations.some(r => !r.capturedAt)) return [];
  const before = baseline(backup);
  if (Object.entries(trialProfile).some(([name, version]) => before.readings[name] !== version)) return [];
  if (!samples.every(isLive) && !samples.every(isUnitRead)) return [];
  samples.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  const [a, b] = samples;
  if (!(before.capturedAt < a.capturedAt && a.capturedAt < b.capturedAt)) return [];
  const groups = isLive(a) ? { Paddles: paddles } : rearGroups;
  const matches = name => {
    const value = a.readings[name];
    if (value == null || value !== b.readings[name]) return false;
    if (name === "Multi-shift limits") return value.split(" / ")[0] === before.readings.Limit.replace(" gears", "");
    return before.readings[name] == null || before.readings[name] === value;
  };
  return Object.entries(groups).filter(([, names]) => names.every(matches))
    .map(([group]) => ({ format: operationFormat, group, backup, samples }));
}

export function operationRows({ group, samples: [first, second] }, after) {
  if (after && (after.source !== first.source || !(after.capturedAt > second.capturedAt))) throw new Error();
  const names = group === "Paddles" ? paddles : rearGroups[group];
  return names.map(name => ({
    name, saved: first.readings[name], current: after?.readings[name] ?? null,
  }));
}

export function buttonRecovery(backup, after, live) {
  const before = baseline(backup);
  if (!after || after.source !== cyclist ||
      Object.entries(trialProfile).some(([field, value]) => before.readings[field] !== value)) return null;
  if (!after.capturedAt || backup.observations.some(r => !r.capturedAt || r.capturedAt >= after.capturedAt)) {
    return "Use a timestamped backup and a later Cyclist reading to check the buttons.";
  }
  const checks = compareObservations([before, after]);
  const changed = checks.filter(c => c.status === "Different");
  if (checks.every(c => c.status === "Same")) return `All ${checks.length} visible fields match the backup.`;
  if (changed.length > 1 || changed.some(c => !paddles.includes(c.name))) {
    return "Review every difference in Cyclist before changing anything.";
  }
  if (checks.some(c => c.status === "Unknown")) {
    if (paddles.some(name => !after.readings[name])) return "Read all four buttons again in Cyclist.";
    const buttons = changed.length ? `${changed[0].name} differs. The other three buttons match.` : "All four buttons match.";
    return buttons + " Read the missing fields in Cyclist before changing anything.";
  }
  if (live && paddles.some(name => live.readings[name] !== after.readings[name])) {
    return "The live buttons and recheck disagree. Reconnect in Cyclist and read both levers again.";
  }
  const [{ name, values }] = changed;
  const label = cyclistLabels[values[0]];
  return `Only ${name} differs. To restore it on the same stationary bike, select ${label} in Cyclist. Leave the other three buttons unchanged. Reconnect and check all fields again.`;
}

function positions(values, direction) {
  const [, from, , to] = teeth(values["S2 " + direction]);
  return [from, to].map(cog => sprockets(values).indexOf(cog) + 1);
}

function point(values, direction, [from, to]) {
  const [big, small] = teeth(values.Chainrings);
  const [start, end] = direction === "up" ? [small, big] : [big, small];
  const cogs = sprockets(values);
  return `${start}×${cogs[from - 1]} → ${end}×${cogs[to - 1]}`;
}

// Keep rear positions fixed when illustrating a drivetrain change.
function project(values, field, value) {
  const copy = { ...values, [field]: value };
  if (field === "Chainrings" || field === "Cassette") {
    for (const direction of ["up", "down"]) {
      copy["S2 " + direction] = point(copy, direction, positions(values, direction));
    }
  }
  return copy;
}

export function proposals(before) {
  const values = before.readings;
  const changes = [];
  function offer(field, options) {
    for (const value of options) {
      if (value === values[field]) continue;
      if ((field === "Chainrings" || field === "Cassette") && !validProfile(project(values, field, value))) continue;
      changes.push({ field, value });
    }
  }
  for (const field of paddles) offer(field, Object.keys(cyclistLabels));
  offer("Chainrings", Object.keys(settings.rings.choices).map(key => key.replace("-", " - ") + "T"));
  offer("Cassette", Object.keys(cassettes).map(size => `11 - ${size}T`));
  for (const direction of ["up", "down"]) {
    const reverse = direction === "up" ? "down" : "up";
    offer("S1 front " + direction, [0, 1, 2, 3, 4].map(n => `Rear ${reverse} ${n}`));
    const points = availablePoints(direction, positions(values, reverse), teeth(values.Chainrings), sprockets(values));
    offer("S2 " + direction, points.map(([key]) => point(values, direction, key.split("-").map(Number))));
  }
  offer("Multi-shift", ["On", "Off"]);
  if (values["Multi-shift"] === "On") {
    offer("Limit", ["No limit", "2 gears", "3 gears"]);
    offer("Interval", [...intervals, "Fast", "Very fast"]);
  }
  for (const profile of ["S1", "S2"]) offer(profile + " interval", intervals);
  offer("Wireless", ["ANT/Bluetooth LE", "ANT", "Bluetooth LE", "Off"]);
  for (const field of ["Front adjustment", "Rear adjustment"]) {
    const current = Number(values[field]);
    offer(field, [current - 1, current + 1].filter(n => Math.abs(n) <= 18).map(String));
  }
  return changes;
}

export function rehearse(before, { field, value }) {
  if (!proposals(before).some(p => p.field === field && p.value === value)) throw new Error();
  return { date: before.date, readings: project(before.readings, field, value) };
}

// A readback is useful only if we also check for unintended changes.
export function checkChange(before, { field, value }, after) {
  const expected = rehearse(before, { field, value }).readings;
  const checks = compareObservations([before, after]);
  const changed = checks.filter(c => c.status === "Different").map(c => c.name);
  const mismatch = checks.some(({ name }) => name !== field && after.readings[name] !== expected[name]);
  let result;
  if (after.source && after.source !== cyclist) throw new Error();
  if (after.source && !newer(after, before)) {
    result = "Reading is not newer than the backup";
  } else if (checks.some(c => c.status === "Unknown")) result = "Incomplete reading";
  else if (!changed.length) result = "Original values";
  else if (mismatch && (field === "Chainrings" || field === "Cassette")) result = "Readback differs from the preview";
  else if (mismatch) result = "Other values changed";
  else if (after.readings[field] !== value) result = "Unexpected value";
  else if (changed.length > 1) result = "Drivetrain and S2 previews match the proposal";
  else result = "Only the proposed value changed";
  return { original: before.readings[field], observed: after.readings[field] ?? "Unknown", result };
}
