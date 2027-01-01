// Local files only. Rehearsals change a temporary copy and never open Bluetooth.
import { cyclist, isLive, isSettings } from "./observations.js";
import { baseline, checkChange, makeBackup, parseFile, proposals, rehearse, reviewPair, reviewTrial } from "./backup.js";
import { backupActions, backupPanel, observationTable, pairReview, trialReview } from "./views.js";

function downloadBackup(files) {
  const saved = makeBackup(files);
  const json = JSON.stringify(saved, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `ritzel-backup-${baseline(saved).date}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function openRecords(output, files) {
  const pair = reviewPair(files);
  if (pair) {
    output.innerHTML = pairReview(pair);
    return;
  }
  const review = reviewTrial(files);
  if (review) {
    output.innerHTML = trialReview(review);
    return;
  }
  const backup = files.find(file => file.observations);
  if (!backup) {
    output.innerHTML = backupActions(files) + observationTable(files);
    const save = output.querySelector("[data-save-backup]");
    if (save) save.onclick = () => downloadBackup(files);
    return;
  }
  openBackup(output, backup, files.find(file => file !== backup));
}

function openBackup(output, backup, after) {
  const before = baseline(backup);
  if (isLive(after) || isSettings(after)) {
    output.innerHTML = observationTable([before, after], ["Backup", after.source]);
    return;
  }
  if (after && after.source !== cyclist) throw new Error();
  const choices = proposals(before);
  output.innerHTML = backupPanel(backup, after, choices) + '<div data-comparison></div>';
  const table = output.querySelector("[data-comparison]");
  const original = observationTable(after ? [before, after] : [before], ["Backup", "Reading"]);
  table.innerHTML = original;
  const field = output.querySelector("[data-field]");
  if (!field) return;
  const select = output.querySelector("[data-proposal]");
  const selected = () => ({ field: field.value, value: select.value });
  const trial = output.querySelector("[data-trial]");
  const undo = output.querySelector("[data-restore]");
  const result = output.querySelector("[data-result]");
  const note = output.querySelector("[data-note]");
  function report(reading) {
    const check = checkChange(before, selected(), reading);
    result.textContent = `${check.result}. Original · ${check.original}. ${after ? "Reading" : "Copy"} · ${check.observed}.`;
  }
  function preview() {
    const copy = rehearse(before, selected());
    result.textContent = Object.entries(copy.readings)
      .filter(([name, value]) => value !== before.readings[name])
      .map(([name, value]) => `${name} · ${before.readings[name]} → ${value}`).join(". ");
  }
  field.onchange = () => {
    select.replaceChildren(...choices.filter(c => c.field === field.value).map(c => new Option(c.value)));
    if (["Chainrings", "Cassette"].includes(field.value)) {
      note.textContent = "The preview keeps rear gear positions fixed and recalculates both S2 tooth counts.";
    } else if (field.value === "Wireless") {
      note.textContent = "Changing wireless mode on the bike could disconnect it.";
    } else if (field.value === "Multi-shift") {
      note.textContent = "The copy keeps the interval and limit. Cyclist may hide both when multi-shift is off.";
    } else note.textContent = "Preview choices may differ from those available on the bike.";
    preview();
  };
  select.onchange = preview;
  field.onchange();
  trial.onclick = () => {
    if (after) return report(after);
    const copy = rehearse(before, selected());
    table.innerHTML = observationTable([before, copy], ["Backup", "Copy"]);
    field.disabled = select.disabled = true;
    trial.hidden = true;
    undo.hidden = false;
    undo.focus();
    report(copy);
  };
  undo.onclick = () => {
    table.innerHTML = original;
    field.disabled = select.disabled = false;
    trial.hidden = false;
    undo.hidden = true;
    result.textContent = "Original values restored on the copy.";
    trial.focus();
  };
}

export async function openFiles({ target }) {
  if (!target.matches("[data-observations]")) return;
  const output = target.nextElementSibling;
  const files = target.files;
  output.replaceChildren();
  if (!files.length) return;
  try {
    if (files.length > 3 || [...files].some(file => file.size > 16384)) throw new Error();
    const records = await Promise.all([...files].map(async file => parseFile(await file.text())));
    if (target.isConnected && files === target.files) openRecords(output, records);
  } catch {
    if (target.isConnected && files === target.files) {
      const error = document.createElement("p");
      error.setAttribute("role", "status");
      error.textContent = files.length >= 3
        ? "Choose a backup and two later Cyclist readings, live paddles followed by Cyclist, or two Di2 settings files. Each needs a capture time."
        : "Choose one or two compatible readings. Compare a backup with one Cyclist, paddle or Di2 settings file.";
      output.replaceChildren(error);
    }
  }
}
