// Only these fields can appear in a local observation. No device or account identifiers.
import { firmwareStatus, releases, version } from "./firmware.js";

export const cyclist = "Cyclist 5.4.8";
const offset = /^(?:0|-?(?:[1-9]|1[0-8]))$/;
const compensation = /^Rear (up|down) [0-4]$/;
const point = /^\d{2}×\d{2} → \d{2}×\d{2}$/;
export const cyclistLabels = {
  "Front next": "Front Shift Next", "Front up": "Front shift up", "Front down": "Front shift down",
  "Rear up": "Rear shift up", "Rear down": "Rear shift down", "RD function": "RD function",
  ...Object.fromEntries([1, 2, 3, 4].map(ch => ["D-FLY " + ch, "D-FLY Ch. " + ch])),
};
const assignment = { test: value => Object.hasOwn(cyclistLabels, value) };
export const paddles = ["Left X", "Left Y", "Right X", "Right Y"];
export const isLive = record => record?.source === "Live paddles";
export const isUnitRead = record => record?.source === "Di2 unit replies";
export const isSettings = record => record?.source === "Di2 settings" || isUnitRead(record);
const interval = /^(Normal|Slow|Very slow)$/;
const fields = new Map([
  ...[...releases.keys()].map(model => [model, version]),
  ["Chainrings", /^(50 - 34|52 - 36|46 - 36)T$/],
  ["Cassette", /^11 - 3[46]T$/],
  ["S1 interval", interval], ["S1 front up", compensation], ["S1 front down", compensation],
  ["S2 interval", interval], ["S2 up", point], ["S2 down", point],
  ["Multi-shift", /^(On|Off)$/], ["Interval", /^(Very slow|Slow|Normal|Fast|Very fast)$/],
  ["Limit", /^(No limit|[23] gears)$/],
  ["Front adjustment", offset], ["Rear adjustment", offset],
  ...paddles.map(name => [name, assignment]),
  ["Wireless", /^(ANT\/Bluetooth LE|ANT|Bluetooth LE|Off)$/],
]);

const batteryValue = /^(100|[1-9]?\d)$/;
const settings = new Map([
  ["Chainrings", fields.get("Chainrings")], ["Cassette", fields.get("Cassette")],
  ["Interval", fields.get("Interval")], ["Wireless", fields.get("Wireless")],
  ["Multi-shift mask", /^([0-9]|1[0-5])$/], ["Multi-shift limits", /^[23] \/ [23]$/],
  ["Front adjustment", offset], ["Rear adjustment", offset],
  ["Active shift mode", /^(Manual|S1|S2)$/],
  ["Front position", /^[12]$/], ["Rear position", /^([1-9]|1[0-2])$/],
  ["Front positions", /^1 to 2$/], ["Rear positions", /^1 to 12$/],
  ["Rear adjustment range", /^-([2-9]|1[0-8]) to ([1-9]|1[0-8])$/],
  ["Battery 26 10", batteryValue], ["Battery 26 40", batteryValue],
]);

// Only an explicit unit reply can distinguish an unlimited direction from a missing value.
const unitFields = new Map([
  ...["Cassette", "Rear adjustment", "Interval", "Multi-shift mask", "Wireless"].map(k => [k, settings.get(k)]),
  ["Gear control front 1", /^(Max FF \/ substitute 0|Max 10 \/ substitute 2)$/],
  ["Gear control front 2", /^Max FF \/ substitute 0$/],
  ["Multi-shift limits", /^(No limit|[23]) \/ (No limit|[23])$/],
]);

// Earlier exports assigned unverified meanings and units to these two tags.
function normalizeSettings(readings) {
  const result = { ...readings };
  for (const [old, tag] of [["Battery charge", "Battery 26 10"], ["Battery capacity", "Battery 26 40"]]) {
    if (!Object.hasOwn(result, old)) continue;
    const value = result[old];
    if (Object.hasOwn(result, tag) || typeof value !== "string" || !value.endsWith("%")) throw new Error();
    result[tag] = value.slice(0, -1);
    delete result[old];
  }
  return result;
}

export function parseObservation(json) {
  return validateObservation(JSON.parse(json));
}

export function validateObservation(record) {
  const { format, date, source, readings, capturedAt } = record;
  if (capturedAt !== undefined && (typeof capturedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(capturedAt) ||
      new Date(capturedAt).toISOString() !== capturedAt.replace("Z", ".000Z") ||
      capturedAt.slice(0, 10) !== date)) throw new Error();
  if (format !== "ritzel-observation-v1" || Object.keys(record).length !== (capturedAt ? 5 : 4) ||
      !(isLive(record) || isSettings(record) || [cyclist, "Cyclist notes"].includes(source)) ||
      typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      !readings || typeof readings !== "object" || !Object.keys(readings).length) throw new Error();
  if (isLive(record) && (!capturedAt || Object.keys(readings).length !== paddles.length ||
      paddles.some(name => !readings[name]))) throw new Error();
  const direct = isSettings(record);
  if (direct && !capturedAt) throw new Error();
  const allowed = isUnitRead(record) ? unitFields : direct ? settings : fields;
  const values = allowed === settings ? normalizeSettings(readings) : readings;
  for (const [name, value] of Object.entries(values)) {
    if (!allowed.has(name) || ((direct || value !== null) &&
        (typeof value !== "string" || !allowed.get(name).test(value)))) {
      throw new Error();
    }
  }
  return direct ? { ...record, readings: values } : record;
}

export function compareObservations(records) {
  if (records.length !== 1 && records.length !== 2) throw new Error();
  const direct = records.some(isSettings);
  if (direct && records.some(isLive)) throw new Error();
  const names = records.some(isUnitRead) ? unitFields.keys() : direct ? settings.keys() : fields.keys();
  return [...names].map(name => {
    const values = records.map(record => record.readings[name] ?? null);
    let status = "";
    if (values.includes(null)) status = "Unknown";
    else if (values.length === 2) status = values[0] === values[1] ? "Same" : "Different";
    else if (releases.has(name)) status = firmwareStatus(name, values[0]);
    return { name, values, status };
  });
}
