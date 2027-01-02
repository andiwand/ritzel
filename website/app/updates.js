// A review is a record of what to compare after reconnecting.
import { families, imageEditor, inventory, rehearsalEditor } from "./images.js";
import { handoffEditor, wiredEditor } from "./wired.js";
import { baseline, parseFile } from "./backup.js";
import { compareVersions, releases } from "./firmware.js";
import { compareObservations, cyclist } from "./observations.js";

const planFormat = "ritzel-firmware-review-v1";

function readBackup(file) {
  if (file?.format !== "ritzel-backup-v1") throw new Error();
  const backup = parseFile(JSON.stringify(file));
  if (!backup.observations.every(r => r.capturedAt)) throw new Error();
  return backup;
}

export function updateReview(records) {
  if (records.length < 1 || records.length > 2) throw new Error();
  const saved = records.find(r => r?.format === planFormat);
  const backup = readBackup(saved ? saved.backup : records.find(r => r?.observations));
  const before = baseline(backup);
  const other = records.find(r => r !== saved && r?.format !== backup.format);
  if (records.length === 2 && !other) throw new Error();
  if (saved) {
    const { model, target } = saved;
    if (Object.keys(saved).length !== 4 || !releases.has(model) || releases.get(model) !== target ||
        compareVersions(before.readings[model], target) >= 0) throw new Error();
    const review = { model, target, original: before.readings[model] };
    if (!other) return review;
    const after = parseFile(JSON.stringify(other));
    if (after.source !== cyclist || !after.capturedAt || after.capturedAt <= before.capturedAt) throw new Error();
    const differences = compareObservations([before, after]).filter(row => row.name !== model && row.status !== "Same");
    return { ...review, actual: after.readings[model] ?? "Unknown", differences };
  }
  const apk = other ? inventory(other) : null;
  const rows = [...releases].map(([model, target]) => {
    const installed = before.readings[model];
    const files = apk?.files.filter(f => families[model].includes(f.family)) ?? [];
    const images = files.filter(f => f.version === target);
    const order = compareVersions(installed, target);
    let status = "Matches list";
    if (order > 0) status = "Ahead of list. Do not downgrade.";
    if (order < 0) status = model.startsWith("ST-") ? "Wired lever connection required" : "Newer release listed";
    if (apk) {
      if (images.length > 1) status += " · Multiple variants";
      else if (images.length === 1) status += " · Hardware match unknown";
      else status += " · Listed file absent";
    }
    const plan = order < 0 ? { format: planFormat, model, target, backup } : null;
    return { model, installed, target, files, status, plan };
  });
  return { rows, apk: apk?.cyclist };
}

function show(output, review, download) {
  function line(text) {
    const p = document.createElement("p");
    p.textContent = text;
    output.append(p);
  }
  if (review.rows) {
    if (review.apk) line(`Cyclist ${review.apk} inventory. File names and versions cannot prove compatibility.`);
    for (const { model, installed, target, status, files, plan } of review.rows) {
      line(`${model} · Installed ${installed} · Listed ${target} · ${status}`);
      for (const file of files) {
        const warning = compareVersions(file.version, installed) < 0 ? " · Older than installed" : "";
        const chip = file.generation ? ` · MCU generation ${file.generation}` : "";
        line(`${file.family} · ${file.version}${chip} · ${file.size} bytes${warning}`);
      }
      if (plan) {
        const save = document.createElement("button");
        save.textContent = "Save check for " + model;
        save.onclick = () => download(plan, `ritzel-check-${model}-${target}.json`);
        output.append(save);
      }
    }
    if (review.rows.some(row => row.plan)) {
      line("Open a saved check on its own for wired update options. The check contains the settings backup only.");
      line("The current button tools require both ST-R7170 levers on 4.3.0. Updating either lever disables those writes.");
    }
    return;
  }
  const { model, original, target, actual, differences } = review;
  line(`${model} · Before ${original} · Expected ${target}`);
  if (!actual) {
    handoffEditor(output, review);
    line("After the update, reconnect in Cyclist. Open this check with a fresh reading of all 23 fields.");
    rehearsalEditor(output, review);
    return;
  }
  line(`Reported after reconnect · ${actual}`);
  for (const row of differences) line(`${row.name} · ${row.values[0]} → ${row.values[1] ?? "Unknown"}`);
  if (actual === target && differences.length === 0) {
    line("The target version and the other 22 visible fields match. Verify pairing and normal shifting before riding.");
  } else {
    line("Update unconfirmed. Stop changes. Check all units in E-TUBE and use Shimano recovery if the update failed.");
  }
}

export function updateEditor(panel, download) {
  wiredEditor(panel);
  imageEditor(panel);
  const picker = panel.querySelector("[data-update]");
  const output = picker.nextElementSibling;
  picker.onchange = async () => {
    const files = picker.files;
    output.replaceChildren();
    if (!files.length) return;
    try {
      if (files.length > 2 || [...files].some(file => file.size > 32768)) throw new Error();
      const records = await Promise.all([...files].map(async file => JSON.parse(await file.text())));
      if (files === picker.files) show(output, updateReview(records), download);
    } catch {
      if (files === picker.files) output.textContent =
        "Choose a timestamped backup with an optional inventory, or a saved check with a later Cyclist reading.";
    }
  };
}
