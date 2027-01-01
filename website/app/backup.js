// Offline only. A matching pair covers the visible Cyclist fields, never a full bike restore.
import { compareObservations, parseObservation } from "./observations.js";
import { cassettes } from "./demo.js";

const format = "ritzel-backup-v1";
const scope = "Cyclist screen values only";
const gaps = ["Active shift mode", "Gear position control", "Separate up and down limits", "Pairing data"];
const limits = ["No limit", "2 gears", "3 gears"];

function validProfile(r) {
  const [big, small] = r.Chainrings.match(/\d+/g).map(Number);
  const cogs = cassettes[Number(r.Cassette.match(/(\d+)T$/)[1])];
  for (const [direction, from, to] of [["up", small, big], ["down", big, small]]) {
    const [a, b, c, d] = r["S2 " + direction].match(/\d+/g).map(Number);
    if (a !== from || c !== to || !cogs.includes(b) || !cogs.includes(d)) return false;
  }
  return true;
}

export function backupIssue(records) {
  if (records.length !== 2) return "Choose two readings to save a backup of the visible fields.";
  if (records.some(r => r.source !== "Cyclist 5.4.8")) {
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
  const observations = records.map(record => parseObservation(JSON.stringify(record)));
  const issue = backupIssue(observations);
  if (issue) throw new Error(issue);
  return { format, scope, missing: [...gaps], observations };
}

export function parseFile(json) {
  const file = JSON.parse(json);
  if (file?.format !== format) return parseObservation(json);
  if (Object.keys(file).length !== 4 || file.scope !== scope || !Array.isArray(file.observations) ||
      JSON.stringify(file.missing) !== JSON.stringify(gaps)) throw new Error();
  return makeBackup(file.observations);
}

export function baseline(backup) {
  const [a, b] = backup.observations;
  return (a.capturedAt ?? a.date) > (b.capturedAt ?? b.date) ? a : b;
}

export function proposals(before) {
  const values = before.readings;
  const changes = [];
  if (values["Left X"] === "Front up" && values["Left Y"] === "Front down") {
    changes.push({ field: "Left X", value: "Front next" });
  }
  if (values["Multi-shift"] === "On") {
    for (const value of limits) {
      if (value !== values.Limit) changes.push({ field: "Limit", value });
    }
  }
  return changes;
}

// A readback is useful only if we also check for unintended changes.
export function checkChange(before, { field, value }, after) {
  if (!proposals(before).some(p => p.field === field && p.value === value)) throw new Error();
  const checks = compareObservations([before, after]);
  const changed = checks.filter(c => c.status === "Different").map(c => c.name);
  let result;
  if (after.source && (after.capturedAt ?? after.date) <= (before.capturedAt ?? before.date)) {
    result = "Reading is not newer than the backup";
  } else if (checks.some(c => c.status === "Unknown")) result = "Incomplete reading";
  else if (!changed.length) result = "Original values";
  else if (changed.some(name => name !== field)) result = "Other values changed";
  else if (after.readings[field] !== value) result = "Unexpected value";
  else result = "Only the proposed value changed";
  return { original: before.readings[field], observed: after.readings[field] ?? "Unknown", result };
}
