// Offline only. A matching pair covers the visible Cyclist fields, never a full bike restore.
import { compareObservations, cyclist, isLive, paddles, validateObservation } from "./observations.js";
import { cassettes } from "./demo.js";

const format = "ritzel-backup-v1";
const scope = "Cyclist screen values only";
const gaps = ["Active shift mode", "Gear position control", "Separate up and down limits", "Pairing data"];
const intervals = ["Very slow", "Slow", "Normal"];

function validProfile(r) {
  const [big, small] = r.Chainrings.match(/\d+/g).map(Number);
  const cogs = cassettes[Number(r.Cassette.match(/(\d+)T$/)[1])];
  for (const [direction, from, to] of [["up", small, big], ["down", big, small]]) {
    const [ring, cog, nextRing, nextCog] = r["S2 " + direction].match(/\d+/g).map(Number);
    if (ring !== from || nextRing !== to || !cogs.includes(cog) || !cogs.includes(nextCog)) return false;
    const change = nextRing / nextCog - ring / cog;
    if (direction === "up" ? change <= 0 : change >= 0) return false;
  }
  return true;
}

export function backupIssue(records) {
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
  if (file?.format !== format) return validateObservation(file);
  if (Object.keys(file).length !== 4 || file.scope !== scope || !Array.isArray(file.observations) ||
      JSON.stringify(file.missing) !== JSON.stringify(gaps)) throw new Error();
  return makeBackup(file.observations);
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
  const recovery = recheck ? leftXRecovery(backup, after, live) : null;
  return { before, live, after, rows, changed, differences, missing, recovery, total: checks.length };
}

// Restrict recovery advice to the configuration tested with Cyclist.
const trialProfile = {
  "RD-R7150": "4.4.0", "FD-R7150": "4.2.0", "BT-DN300": "4.2.0",
  "ST-R7170-L": "4.3.0", "ST-R7170-R": "4.3.0",
  "Left Y": "Front down", "Right X": "Rear down", "Right Y": "Rear up",
};

export function leftXRecovery(backup, after, live) {
  const before = baseline(backup);
  const original = before.readings["Left X"];
  const target = proposals(before).find(p => p.field === "Left X")?.value;
  if (!target || !after || after.source !== cyclist ||
      Object.entries(trialProfile).some(([field, value]) => before.readings[field] !== value)) return null;
  if (!after.capturedAt || backup.observations.some(r => !r.capturedAt || r.capturedAt >= after.capturedAt)) {
    return "Use a timestamped backup and a later Cyclist reading to check left X.";
  }
  const checks = compareObservations([before, after]);
  const changed = checks.filter(c => c.status === "Different");
  if (checks.every(c => c.status === "Same")) return `All ${checks.length} visible fields match the backup.`;
  if (changed.some(c => c.name !== "Left X" || c.values[1] !== target)) {
    return "Changes go beyond the left X trial. Review every difference in Cyclist before changing anything.";
  }
  if (checks.some(c => c.status === "Unknown")) {
    if (paddles.some(name => !after.readings[name])) return "Read all four buttons again in Cyclist.";
    const buttons = changed.length ? "Left X differs. The other three buttons match." : "All four buttons match.";
    return buttons + " Read the missing fields in Cyclist before changing anything.";
  }
  if (live && paddles.some(name => live.readings[name] !== after.readings[name])) {
    return "The live buttons and recheck disagree. Reconnect in Cyclist and read both levers again.";
  }
  const label = original === "Front up" ? "Front shift up" : "Front Shift Next";
  return `Only left X differs. To restore it on the same stationary bike, select ${label} in Cyclist. Keep left Y on Front shift down. Reconnect and check all fields again.`;
}

export function proposals(before) {
  const values = before.readings;
  const changes = [];
  function offer(field, options) {
    for (const value of options) {
      if (value !== values[field]) changes.push({ field, value });
    }
  }
  const front = ["Front up", "Front next"];
  if (front.includes(values["Left X"]) && values["Left Y"] === "Front down") {
    offer("Left X", front);
  }
  if (values["Multi-shift"] === "On") {
    offer("Limit", ["No limit", "2 gears", "3 gears"]);
    offer("Interval", [...intervals, "Fast", "Very fast"]);
  }
  for (const profile of ["S1", "S2"]) offer(profile + " interval", intervals);
  for (const field of ["Front adjustment", "Rear adjustment"]) {
    const current = Number(values[field]);
    offer(field, [current - 1, current + 1].filter(n => Math.abs(n) <= 18).map(String));
  }
  return changes;
}

// A readback is useful only if we also check for unintended changes.
export function checkChange(before, { field, value }, after) {
  if (!proposals(before).some(p => p.field === field && p.value === value)) throw new Error();
  const checks = compareObservations([before, after]);
  const changed = checks.filter(c => c.status === "Different").map(c => c.name);
  let result;
  if (after.source && after.source !== cyclist) throw new Error();
  if (after.source && !newer(after, before)) {
    result = "Reading is not newer than the backup";
  } else if (checks.some(c => c.status === "Unknown")) result = "Incomplete reading";
  else if (!changed.length) result = "Original values";
  else if (changed.some(name => name !== field)) result = "Other values changed";
  else if (after.readings[field] !== value) result = "Unexpected value";
  else result = "Only the proposed value changed";
  return { original: before.readings[field], observed: after.readings[field] ?? "Unknown", result };
}
