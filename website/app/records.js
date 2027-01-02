// Local files only. Rehearsals change a temporary copy and never open Bluetooth.
import { cyclist, isLive, isSettings, paddles } from "./observations.js";
import { baseline, checkChange, isOperation, makeBackup, operations, parseFile, proposals, rehearse, reviewPair, reviewTrial } from "./backup.js";
import { backupActions, backupPanel, operationPanel, observationTable, pairReview, trialReview } from "./views.js";

export function download(saved, name) {
  const json = JSON.stringify(saved, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function openRecords(output, files) {
  const operation = files.find(isOperation);
  if (operation) {
    if (files.length > 2) throw new Error();
    output.innerHTML = operationPanel(operation, files.find(file => file !== operation));
    return;
  }
  const available = operations(files);
  if (available.length) {
    const [a, b] = available[0].samples;
    output.innerHTML = (isLive(a) ? observationTable([a, b]) : pairReview(reviewPair(files))) +
      "<p>Use readings from the same bike. Save matching groups for comparison only.</p>";
    for (const item of available) {
      const button = document.createElement("button");
      button.textContent = "Save " + item.group;
      button.onclick = () => download(item, `ritzel-${item.group.toLowerCase().replaceAll(" ", "-")}-${b.date}.json`);
      output.append(button);
    }
    return;
  }
  if (files.length === 3 && files.some(file => file.observations) && files.filter(isLive).length === 2) {
    output.innerHTML = observationTable(files.filter(isLive)) +
      "<p>No group saved. Check all four functions against the backup and use two distinct, later sessions.</p>";
    return;
  }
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
    if (save) save.onclick = () => {
      const saved = makeBackup(files);
      download(saved, `ritzel-backup-${baseline(saved).date}.json`);
    };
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
    const { field, value } = selected();
    const shared = paddles.filter(name => name !== field && copy.readings[name] === value);
    const warning = paddles.includes(field) && shared.length ? `. Also assigned to ${shared.join(", ")}.` : "";
    result.textContent = Object.entries(copy.readings)
      .filter(([name, value]) => value !== before.readings[name])
      .map(([name, value]) => `${name} · ${before.readings[name]} → ${value}`).join(". ") + warning;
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
        ? "Use a timestamped backup and two later readings. Check their sources, times and paddle assignments."
        : "Select compatible files. An operation needs a later reading from the same source.";
      output.replaceChildren(error);
    }
  }
}
