// Real bikes are read-only. Demo edits last until the user leaves.
import { bluetoothSupport, createDi2 } from "./di2/index.js";
import { observeReadings, sessionStats } from "./readings.js";
import { maintenanceEditor } from "./maintenance.js";
import { download, openFiles } from "./records.js";
import { firmwareStatus } from "./firmware.js";
import { updateEditor } from "./updates.js";
import { app, start } from "./views.js";
import { buttonKeys, holdSteps, paired, preview, profile, profileEdit, settings, storageKey, unread, valueOf } from "./demo.js";

const site = document.getElementById("site");
const root = document.getElementById("app");
const landing = document.getElementById("start");
const idle = { status: "idle", snapshot: null, issue: null };
const fresh = () => ({ tab: "bike", detail: null, gear: null, lastButton: null, search: "", stats: null, pressed: [], changes: {}, pending: null });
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
  let track = sessionStats();
  stopObserving = observeReadings(link, next => {
    if (bike !== link) return;
    state.link = next;
    if (next.status !== "connected") {
      Object.assign(state, fresh());
      track = sessionStats();
    } else if (!state.demo) state.stats = track(next.snapshot);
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

const screen = () => [state.link.status, state.tab, state.detail, !!state.pending, state.pending?.holding, state.pending?.done, unread(state).length].join();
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
    const historyPanel = landing.querySelector(".service");
    landing.innerHTML = start(state);
    updateEditor(landing.querySelector(".updates"), download);
    const panel = landing.querySelector(".service");
    if (historyPanel) panel.replaceWith(historyPanel);
    else maintenanceEditor(panel, download);
    if (!di2) for (const button of landing.querySelectorAll("[data-act]")) button.disabled = true;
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
  if (key === "bikeName" && (!value.trim() || value.length > 24)) return;
  const to = range ? Number(value) : value;
  if (range && (!Number.isInteger(to) || Math.abs(to) > range)) return;
  if (choices && !Object.hasOwn(choices, to)) return;
  if (String(to) === String(valueOf(state, key))) return;
  opener = selector(from);
  const hold = buttonKeys.includes(key) && paired(state, key);
  state.pending = { key, storage: storageKey(state, key), from: valueOf(state, key), to, hold };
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
  press: ({ key }) => {
    if (!state.pressed.includes(key)) state.pressed = [...state.pressed, key];
    const [next] = unread(state);
    if (next) opener = `[data-act="press"][data-key="${next}"]`;
  },
  test: ({ key }) => {
    state.lastButton = key;
    if (paired(state, key)) shift(valueOf(state, key));
  },
  set: ({ key, value }, element) => ask(key, value, element),
  name: (_, element) => ask("bikeName", root.querySelector("#bike-name").value.trim(), element),
  profile: ({ value }, element) => {
    const target = root.querySelector(value === "copy" ? "#copy-to" : "#profile-name");
    opener = selector(element);
    state.pending = profileEdit(state, value, target.value);
  },
  cancel: () => { state.pending = null; },
  write: () => {
    if (state.pending.hold && !state.pending.holding) {
      state.pending.holding = true;
      return;
    }
    const { storage, to } = state.pending;
    state.changes = state.pending.after ?? { ...state.changes, [storage]: to };
    state.lastButton = null;
    state.pending.done = true;
  },
  keep: () => { state.pending = null; },
  undo: () => {
    const { hold, from, to } = state.pending;
    if (hold) {
      state.pending = { ...state.pending, from: to, to: from, holding: true, done: false };
      return;
    }
    state.changes = state.pending.before ?? { ...state.changes, [state.pending.storage]: state.pending.from };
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

landing.addEventListener("change", openFiles);

document.addEventListener("change", event => {
  if (event.target.id === "button-search") {
    state.search = event.target.value;
    draw();
    return;
  }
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
  for (const button of landing.querySelectorAll("[data-act]")) button.disabled = false;
} catch {
  landing.querySelector(".acts").textContent = "The bike app couldn't start. You can still check firmware below.";
}
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
