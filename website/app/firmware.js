// Component firmware only. See spec/cyclist.md for the source and refresh procedure.
export const checked = "31 Dec 2026";
export const releases = new Map([
  ["RD-R7150", "4.4.0"],
  ["FD-R7150", "4.2.0"],
  ["ST-R7170-L", "4.4.0"],
  ["ST-R7170-R", "4.4.0"],
  ["BT-DN300", "4.2.0"],
]);

export function firmwareStatus(model, installed) {
  const key = model?.trim().toUpperCase();
  const listed = releases.get(key === "ST-R7170" ? "ST-R7170-L" : key);
  const version = installed?.trim();
  if (!listed || !version || !/^[1-9]\d{0,2}\.\d{1,3}\.\d{1,3}$/.test(version)) return "Unverified";
  const parts = version.split(".").map(Number);
  for (const [i, expected] of listed.split(".").map(Number).entries()) {
    if (parts[i] < expected) return `Newer listed · ${listed}`;
    if (parts[i] > expected) return "Ahead of list";
  }
  return "Matches list";
}
