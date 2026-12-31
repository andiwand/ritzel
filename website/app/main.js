// Real bikes are read-only. Demo edits last until the user leaves.
import { bluetoothSupport, createDi2 } from "./di2/index.js";
import { app, settings, start, valueOf } from "./views.js";

const site = document.getElementById("site");
const root = document.getElementById("app");
const landing = document.getElementById("start");
const idle = { status: "idle", snapshot: null, issue: null };
const fresh = () => ({ tab: "bike", detail: null, gear: null, changes: {}, pending: null });
const state = { ...fresh(), support: bluetoothSupport(), demo: false, link: idle };

// Initialize before the click so the Bluetooth chooser keeps its user gesture.
let di2 = null;
let bike = null;

// Repeated notifications should not replace focused controls.
function sameReadings(a, b) {
  return a.battery === b.battery && a.model === b.model && a.firmware === b.firmware &&
    a.rear?.number === b.rear?.number && a.rear?.count === b.rear?.count && a.problem === b.problem;
}

function use(kind) {
  bike?.close();
  state.demo = kind === "simulator";
  const link = di2[kind]();
  bike = link;
  link.observe(next => {
    if (bike !== link) return;
    if (next.status === "connected" && state.link.status === "connected" &&
        sameReadings(state.link.snapshot, next.snapshot)) return;
    state.link = next;
    if (next.status !== "connected") Object.assign(state, fresh());
    draw();
  });
  link.connect();
}

function leave() {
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
  if (!state.demo) return;
  const to = settings[key].range ? Number(value) : value;
  if (String(to) === String(valueOf(state, key))) return;
  opener = selector(from);
  state.pending = { key, from: valueOf(state, key), to };
}

const actions = {
  connect: () => use("bluetooth"),
  demo: () => use("simulator"),
  again: () => { bike.connect(); },
  disconnect: leave,
  tab: ({ key }) => Object.assign(state, { tab: key, detail: null }),
  open: ({ key }) => { state.detail = key; },
  close: () => { opener = `[data-act="open"][data-key="${state.detail}"]`; state.detail = null; },
  easier: () => shift(-1),
  harder: () => shift(1),
  set: ({ key, value }, element) => ask(key, value, element),
  cancel: () => { state.pending = null; },
  write: () => {
    const { key, to } = state.pending;
    state.changes[key] = to;
    state.pending.done = true;
  },
  keep: () => { state.pending = null; },
  undo: () => {
    state.changes[state.pending.key] = state.pending.from;
    state.pending = null;
  },
};

function shift(by) {
  if (!state.demo) return;
  const gear = state.gear ?? state.link.snapshot.rear;
  const number = Math.max(1, Math.min(gear.count, gear.number + by));
  state.gear = { ...gear, number };
}

document.addEventListener("click", event => {
  const element = event.target.closest("[data-act]");
  if (!element) return;
  const { act } = element.dataset;
  actions[act](element.dataset, element);
  // Connection actions redraw through the link observer.
  if (!["connect", "demo", "again"].includes(act)) draw();
});
document.addEventListener("change", event => {
  const { key } = event.target.dataset;
  if (!key) return;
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
  if (state.pending) state.pending = null;
  else if (state.detail) actions.close();
  else if (state.tab !== "bike") state.tab = "bike";
  else leave();
  draw();
});

draw();
try {
  di2 = await createDi2();
  draw();
} catch {
  landing.textContent = "Ritzel couldn't start in this browser. Try a current version of Chrome, Edge, Firefox or Safari.";
}
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
