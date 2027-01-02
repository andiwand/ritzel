// Component firmware only. See spec/cyclist.md for the source and refresh procedure.
export const checked = "1 Jan 2027";
export const releases = new Map([
  ["RD-R7150", "4.4.0"],
  ["FD-R7150", "4.2.0"],
  ["ST-R7170-L", "4.4.0"],
  ["ST-R7170-R", "4.4.0"],
  ["BT-DN300", "4.2.0"],
]);

export const version = /^[1-9]\d{0,2}\.\d{1,3}\.\d{1,3}$/;

export function firmwareStatus(model, installed) {
  const key = model?.trim().toUpperCase();
  const listed = releases.get(key === "ST-R7170" ? "ST-R7170-L" : key);
  const value = installed?.trim();
  if (!listed || !value || !version.test(value)) return "Unverified";
  const order = compareVersions(value, listed);
  if (order < 0) return `Newer listed · ${listed}`;
  if (order > 0) return "Ahead of list";
  return "Matches list";
}

export function compareVersions(installed, target) {
  const parts = installed.split(".").map(Number);
  for (const [i, expected] of target.split(".").map(Number).entries()) {
    if (parts[i] !== expected) return parts[i] - expected;
  }
  return 0;
}
