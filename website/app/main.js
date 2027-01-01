// Real bikes are read-only. Demo edits last until the user leaves.
import { bluetoothSupport, createDi2 } from "./di2/index.js";
import { observeReadings } from "./readings.js";
import { isLive } from "./observations.js";
import { firmwareStatus } from "./firmware.js";
import { baseline, checkChange, makeBackup, parseFile, proposals, reviewTrial } from "./backup.js";
import { app, backupActions, backupPanel, observationTable, start, trialReview } from "./views.js";
import { holdSteps, paired, preview, profile, settings, storageKey, valueOf } from "./demo.js";

const site = document.getElementById("site");
const root = document.getElementById("app");
const landing = document.getElementById("start");
const idle = { status: "idle", snapshot: null, issue: null };
const fresh = () => ({ tab: "bike", detail: null, gear: null, lastButton: null, changes: {}, pending: null });
const state = { ...fresh(), support: bluetoothSupport(), demo: false, link: idle };

// Initialize before the click so the Bluetooth chooser keeps its user gesture.
let di2 = null;
let bike = null;
let stopObserving;

function use(kind) {
  stopObserving?.();
  bike?.close();
  state.demo = kind === "simulator";
  const link = di2[kind]();
  bike = link;
  stopObserving = observeReadings(link, next => {
    if (bike !== link) return;
    state.link = next;
    if (next.status !== "connected") Object.assign(state, fresh());
    draw();
  });
  link.connect();
}

function leave() {
  stopObserving?.();
  stopObserving = null;
  clearTimeout(timer);
  bike?.close();
  bike = null;
  Object.assign(state, fresh(), { demo: false, link: idle });
}

const screen = () => [state.link.status, state.tab, state.detail, !!state.pending, state.pending?.done].join();
let shown = "";
let opener = null;

function draw() {
  const open = state.link.status !== "idle";
  if (open === root.hidden) {
    site.hidden = open;
    root.hidden = !open;
    scrollTo(0, 0);
    if (!open && history.state?.ritzel && !document.hidden) history.back();
  }
  if (!open) {
    root.replaceChildren();
    opener = null;
    landing.innerHTML = start(state);
    if (!di2) for (const button of landing.querySelectorAll("button")) button.disabled = true;
    if (shown) landing.querySelector("button")?.focus({ preventScroll: true });
    shown = "";
    return;
  }
  // Keep one history entry while Back steps through the open screens.
  if (!history.state?.ritzel) history.pushState({ ritzel: true }, "");
  const now = screen();
  const same = now === shown;
  const scroll = root.querySelector(".sheet")?.scrollTop ?? 0;
  const focus = root.contains(document.activeElement) ? selector(document.activeElement) : null;
  root.innerHTML = app(state);
  shown = now;
  const dialog = root.querySelector(".change");
  for (const part of root.querySelectorAll(".field,.sheet,.tabs")) part.inert = !!dialog;
  if (same || state.pending || opener) root.querySelector(".sheet").scrollTop = scroll;
  let target;
  if (dialog) target = dialog.querySelector(same && focus ? focus : "h3");
  else if (same) target = focus && root.querySelector(focus);
  else target = (opener && root.querySelector(opener)) || root.querySelector(".sheet h2");
  if (target?.disabled) target = target.parentElement.querySelector("button:enabled");
  target?.focus({ preventScroll: true });
  if (opener && !dialog) target?.scrollIntoView({ block: "nearest" });
  if (!dialog) opener = null;
}

function selector(element) {
  if (element.id) return `#${CSS.escape(element.id)}`;
  const keys = ["act", "key", element.dataset.step ? "step" : "value"];
  return keys.filter(key => element.dataset[key] !== undefined)
    .map(key => `[data-${key}="${CSS.escape(element.dataset[key])}"]`).join("") || null;
}

function ask(key, value, from) {
  if (!profile(state)) return;
  const { range, choices } = settings[key];
  const to = range ? Number(value) : value;
  if (range && (!Number.isInteger(to) || Math.abs(to) > range)) return;
  if (choices && !Object.hasOwn(choices, to)) return;
  if (String(to) === String(valueOf(state, key))) return;
  opener = selector(from);
  state.pending = { key, storage: storageKey(state, key), from: valueOf(state, key), to };
}

const actions = {
  connect: () => use("bluetooth"),
  demo: () => use("simulator"),
  again: () => { bike.connect(); },
  disconnect: leave,
  tab: ({ key }) => Object.assign(state, { tab: key, detail: null }),
  open: ({ key }) => { state.detail = key; state.lastButton = null; },
  close: () => { opener = `[data-act="open"][data-key="${state.detail}"]`; state.detail = null; },
  easier: () => shift("rearDown"),
  harder: () => shift("rearUp"),
  front: () => shift("frontNext"),
  step: ({ key }) => shift(key),
  hold: ({ key }) => playHold(key),
  test: ({ key }) => {
    state.lastButton = key;
    if (paired(state, key)) shift(valueOf(state, key));
  },
  set: ({ key, value }, element) => ask(key, value, element),
  cancel: () => { state.pending = null; },
  write: () => {
    const { storage, to } = state.pending;
    state.changes[storage] = to;
    state.lastButton = null;
    state.pending.done = true;
  },
  keep: () => { state.pending = null; },
  undo: () => {
    state.changes[state.pending.storage] = state.pending.from;
    state.pending = null;
  },
};

function shift(action) {
  if (profile(state)) state.gear = preview(state, action);
}

let timer;
function playHold(action) {
  if (!profile(state)) return;
  const steps = holdSteps(state, action);
  function next() {
    const step = steps.shift();
    if (!step || !profile(state)) return;
    state.gear = step.gear;
    draw();
    if (steps.length) timer = setTimeout(next, steps[0].delay);
  }
  next();
}

document.addEventListener("click", event => {
  const element = event.target.closest("[data-act]");
  if (!element) return;
  clearTimeout(timer);
  const { act } = element.dataset;
  actions[act](element.dataset, element);
  // Connections and timed holds redraw themselves.
  if (!["connect", "demo", "again", "hold"].includes(act)) draw();
});
landing.addEventListener("input", ({ target }) => {
  const { model } = target.dataset;
  if (model) target.nextElementSibling.textContent = target.value ? firmwareStatus(model, target.value) : "";
});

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
    if (save) save.onclick = () => {
      const saved = makeBackup(files);
      const json = JSON.stringify(saved, null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `ritzel-backup-${baseline(saved).date}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };
    return;
  }
  const before = baseline(backup);
  const after = files.find(file => file !== backup);
  if (isLive(after)) {
    output.innerHTML = observationTable([before, after], ["Backup", after.source]);
    return;
  }
  if (after && after.source !== "Cyclist 5.4.8") throw new Error();
  output.innerHTML = backupPanel(backup, after) + '<div data-comparison></div>';
  const table = output.querySelector("[data-comparison]");
  const original = observationTable(after ? [before, after] : [before], ["Backup", "Reading"]);
  table.innerHTML = original;
  const select = output.querySelector("[data-proposal]");
  if (!select) return;
  const choices = proposals(before);
  const selected = () => choices[select.selectedIndex];
  const trial = output.querySelector("[data-trial]");
  const undo = output.querySelector("[data-restore]");
  const result = output.querySelector("[data-result]");
  const copy = { date: before.date, readings: { ...before.readings } };
  function report() {
    const check = checkChange(before, selected(), after ?? copy);
    result.textContent = `${check.result}. Original · ${check.original}. ${after ? "Reading" : "Copy"} · ${check.observed}.`;
  }
  function preview() {
    const { field, value } = selected();
    result.textContent = `${field} · ${before.readings[field]} → ${value}`;
  }
  select.onchange = preview;
  preview();
  trial.onclick = () => {
    if (!after) {
      const { field, value } = selected();
      copy.readings[field] = value;
      table.innerHTML = observationTable([before, copy], ["Backup", "Copy"]);
      select.disabled = true;
      trial.hidden = true;
      undo.hidden = false;
      undo.focus();
    }
    report();
  };
  undo.onclick = () => {
    const { field } = selected();
    copy.readings[field] = before.readings[field];
    table.innerHTML = original;
    select.disabled = false;
    trial.hidden = false;
    undo.hidden = true;
    report();
    trial.focus();
  };
}

landing.addEventListener("change", async ({ target }) => {
  if (!target.matches("[data-observations]")) return;
  const output = target.nextElementSibling;
  const files = target.files;
  output.replaceChildren();
  if (!files.length) return;
  try {
    if (files.length > 3 || [...files].some(file => file.size > 16384)) throw new Error();
    const records = await Promise.all([...files].map(async file => parseFile(await file.text())));
    if (files === target.files) openRecords(output, records);
  } catch {
    if (files === target.files) {
      const error = document.createElement("p");
      error.setAttribute("role", "status");
      error.textContent = files.length === 3
        ? "Choose a backup, a later live paddle file and a final Cyclist reading. Each needs a capture time."
        : "Choose up to two Cyclist or live paddle files, or a backup with one optional reading.";
      output.replaceChildren(error);
    }
  }
});
document.addEventListener("change", event => {
  const { key } = event.target.dataset;
  if (!key) return;
  clearTimeout(timer);
  ask(key, event.target.value, event.target);
  draw();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && state.pending) {
    state.pending = null;
    draw();
  }
});
root.addEventListener("click", event => {
  // The name in the app leads back to the start without loading the page again.
  if (!event.target.closest(".brand")) return;
  event.preventDefault();
  leave();
  draw();
});
addEventListener("popstate", () => {
  if (root.hidden) return;
  clearTimeout(timer);
  if (state.pending) state.pending = null;
  else if (state.detail) actions.close();
  else if (state.tab !== "bike") state.tab = "bike";
  else leave();
  draw();
});

draw();
try {
  di2 = await createDi2();
  for (const button of landing.querySelectorAll("button")) button.disabled = false;
} catch {
  landing.querySelector(".acts").textContent = "The bike app couldn't start. You can still check firmware below.";
}
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
