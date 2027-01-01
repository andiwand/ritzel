// Local files only. Rehearsals change a temporary copy and never open Bluetooth.
import { cyclist, isLive, isSettings } from "./observations.js";
import { baseline, checkChange, makeBackup, parseFile, proposals, reviewTrial } from "./backup.js";
import { backupActions, backupPanel, observationTable, trialReview } from "./views.js";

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
  const select = output.querySelector("[data-proposal]");
  if (!select) return;
  const selected = () => choices[select.selectedIndex];
  const trial = output.querySelector("[data-trial]");
  const undo = output.querySelector("[data-restore]");
  const result = output.querySelector("[data-result]");
  const recovery = output.querySelector("[data-recovery]");
  function report(reading) {
    const check = checkChange(before, selected(), reading);
    result.textContent = `${check.result}. Original · ${check.original}. ${after ? "Reading" : "Copy"} · ${check.observed}.`;
  }
  function preview() {
    const { field, value } = selected();
    if (recovery) recovery.hidden = field !== "Left X";
    result.textContent = `${field} · ${before.readings[field]} → ${value}`;
  }
  select.onchange = preview;
  preview();
  trial.onclick = () => {
    if (after) return report(after);
    const { field, value } = selected();
    const copy = { date: before.date, readings: { ...before.readings, [field]: value } };
    table.innerHTML = observationTable([before, copy], ["Backup", "Copy"]);
    select.disabled = true;
    trial.hidden = true;
    undo.hidden = false;
    undo.focus();
    report(copy);
  };
  undo.onclick = () => {
    table.innerHTML = original;
    select.disabled = false;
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
        ? "Choose a backup, a later live paddle file and a final Cyclist reading. Each needs a capture time."
        : "Choose one or two compatible readings. Compare a backup with one Cyclist, paddle or Di2 settings file.";
      output.replaceChildren(error);
    }
  }
}
