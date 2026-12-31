// Turns the website into the app: holds the state, draws the screens of views.js and passes clicks to the bike.
// It only reads from a real bike. Changing a setting only works on the demo bike, and only in this page's memory.
import { bluetoothSupport, createDi2 } from "./di2/index.js";
import { app, settings, start, valueOf } from "./views.js";

const site = document.getElementById("site");
const root = document.getElementById("app");
const landing = document.getElementById("start");
const idle = { status: "idle", snapshot: null, issue: null };
const fresh = { tab: "bike", detail: null, gear: null, changes: {}, pending: null };
const state = { ...fresh, support: bluetoothSupport(), demo: false, link: idle };

// Loaded right away: the browser only shows its list of devices directly after a click.
let di2 = null;
let bike = null;

function use(kind) {
  bike?.close();
  Object.assign(state, fresh, { demo: kind === "simulator", link: idle });
  const link = di2[kind]();
  bike = link;
  link.observe(next => {
    if (bike !== link) return;
    state.link = next;
    if (next.status !== "connected") Object.assign(state, fresh);
    draw();
  });
  link.connect();
}

function leave() {
  bike?.close();
  bike = null;
  Object.assign(state, fresh, { demo: false, link: idle });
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
    // One entry in the history, so that the back button goes back in the app.
    if (open && !history.state?.ritzel) history.pushState({ ritzel: true }, "");
  }
  if (!open) {
    landing.innerHTML = start(state);
    if (!di2) for (const button of landing.querySelectorAll("button")) button.disabled = true;
    if (shown) landing.querySelector("button")?.focus({ preventScroll: true });
    shown = "";
    return;
  }
  const now = screen();
  const same = now === shown;
  const scroll = root.querySelector(".sheet")?.scrollTop ?? 0;
  const focus = root.contains(document.activeElement) ? selector(document.activeElement) : null;
  root.innerHTML = app(state);
  shown = now;
  const dialog = root.querySelector(".change");
  for (const part of root.querySelectorAll(".field,.sheet,.tabs")) part.inert = !!dialog;
  if (same || state.pending) root.querySelector(".sheet").scrollTop = scroll;
  const target = dialog ? dialog.querySelector(same && focus ? focus : "h3")
    : same ? focus && root.querySelector(focus) : (opener && root.querySelector(opener)) || root.querySelector(".sheet h2");
  target?.focus({ preventScroll: true });
  if (!dialog) opener = null;
}

const selector = element => element.id ? `#${element.id}`
  : ["act", "key", "value"].filter(k => element.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(element.dataset[k])}"]`).join("") || null;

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
  // The same bike again, without choosing it from the list once more.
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
  const gear = state.gear ?? state.link.snapshot.rear;
  const number = Math.max(1, Math.min(gear.count, gear.number + by));
  if (state.demo) state.gear = { ...gear, number };
}

document.addEventListener("click", event => {
  const element = event.target.closest("[data-act]");
  if (!element) return;
  actions[element.dataset.act](element.dataset, element);
  draw();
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
