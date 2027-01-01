import { batteryPacket, changeRequest, drawers, exchanges, functions, gearPacket, kinds, paddlePacket, presses } from "./data.js";
import { picture } from "../app/picture.js";

const $ = id => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// A row of buttons where one is chosen.
function choices(root, options, chosen, pick) {
  root.innerHTML = Object.entries(options).map(([key, text]) => `<button type="button" data-key="${key}">${text}</button>`).join("");
  function mark(key) {
    for (const button of root.children) button.setAttribute("aria-pressed", button.dataset.key === key);
  }
  root.onclick = event => {
    const key = event.target.closest("button")?.dataset.key;
    if (key === undefined) return;
    mark(key);
    pick(key);
  };
  mark(String(chosen));
}

// Bytes explain themselves when chosen. The choice survives a change of the packet.
function packet(root, note, first) {
  let bytes = [];
  let at = first;
  function mark() {
    [...root.children].forEach((button, i) => button.setAttribute("aria-pressed", i === at));
    note.textContent = bytes[at].note;
  }
  function pick(event) {
    const button = event.target.closest("button");
    if (!button) return;
    at = [...root.children].indexOf(button);
    mark();
  }
  root.onclick = pick;
  root.onpointerover = event => { if (event.pointerType === "mouse") pick(event); };
  return (next, focus = at) => {
    bytes = next;
    at = Math.min(focus, bytes.length - 1);
    root.innerHTML = bytes.map((b, i) =>
      `<button type="button" class="${b.role}" aria-label="Byte ${i}: ${b.text === "··" ? "unknown" : b.text}">${b.text}</button>`).join("");
    mark();
  };
}

// 1. Conversations
const shifting = { on: "The bike shifts", may: "Shifting may pause", paused: "Shifting is paused" };
let talk = exchanges.gears;
let step = 0;
let timer;

function stop() {
  clearInterval(timer);
  timer = undefined;
  $("play").textContent = "Play";
}

function showStep(next) {
  step = next;
  const { dir, label, code, shift, text } = talk.steps[step];
  const stage = $("stage");
  stage.dataset.dir = dir;
  stage.dataset.shift = shift;
  $("shift").textContent = shifting[shift];
  $("message").innerHTML = `<b>${label}</b>${code ? `<code>${code}</code>` : ""}`;
  $("caption").textContent = text;
  [...$("steps").children].forEach((item, i) => {
    item.className = i < step ? "past" : "";
    if (i === step) item.firstChild.setAttribute("aria-current", "step");
    else item.firstChild.removeAttribute("aria-current");
  });
  $("next").textContent = step + 1 < talk.steps.length ? "Next" : "Start again";
  if (!calm.matches) {
    $("message").getAnimations().forEach(a => a.cancel());
    const x = { out: "-40%", in: "40%", none: "0" }[dir];
    $("message").animate([{ opacity: 0, transform: `translateX(${x})` }, { opacity: 1, transform: "none" }],
      { duration: 450, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
}

function showTalk(key) {
  stop();
  talk = exchanges[key];
  $("who").textContent = talk.who;
  $("status").textContent = talk.status;
  $("status").classList.toggle("now", !!talk.now);
  $("from").textContent = talk.from;
  $("steps").innerHTML = talk.steps.map(s => `<li><button type="button">${s.label}</button></li>`).join("");
  showStep(0);
}

choices($("talks"), Object.fromEntries(Object.entries(exchanges).map(([key, e]) => [key, e.title])), "gears", showTalk);
$("steps").onclick = event => {
  const item = event.target.closest("li");
  if (!item) return;
  stop();
  showStep([...$("steps").children].indexOf(item));
};
$("next").onclick = () => { stop(); showStep((step + 1) % talk.steps.length); };
$("play").onclick = () => {
  if (timer) return stop();
  if (step + 1 === talk.steps.length) showStep(0);
  $("play").textContent = "Pause";
  timer = setInterval(() => {
    showStep(step + 1);
    if (step + 1 === talk.steps.length) stop();
  }, 3200);
};
showTalk("gears");

// 2. Packets
const state = { front: 1, rear: 4, battery: 50, x: 2, press: 0 };
const showPacket = packet($("bytes"), $("byte-note"), 5);
const range = (key, label, min, max) =>
  `<label>${label}<input type="range" data-key="${key}" min="${min}" max="${max}" value="${state[key]}"></label>`;
const select = (key, label, options) => `<label>${label}<select data-key="${key}">${Object.entries(options).map(([value, text]) =>
  `<option value="${value}"${Number(value) === state[key] ? " selected" : ""}>${text}</option>`).join("")}</select></label>`;
const packets = {
  gears: {
    title: "Gears", focus: 5,
    controls: () => range("rear", "Rear gear", 1, 12) + range("front", "Chainring", 1, 2),
    bytes: () => gearPacket(state.front, state.rear),
    view: () => `${picture({ rear: { number: state.rear, count: 12 } })}<strong>${state.front}-${state.rear}</strong>`,
  },
  battery: {
    title: "Battery", focus: 0,
    controls: () => range("battery", "Charge", 0, 100),
    bytes: () => batteryPacket(state.battery),
    view: () => `<div class="cell"><i style="width:${state.battery}%"></i></div><strong>${state.battery}%</strong>`,
  },
  paddle: {
    title: "Paddle press", focus: 4,
    controls: () => select("x", "What left X does", functions) + select("press", "What you do with it", { 0: "Press", 2: "Hold", 1: "Release" }),
    bytes: () => paddlePacket(state.x, state.press),
    view: () => `<div class="paddles"><span class="${presses[state.press]}"><b>X</b>${functions[state.x]}</span><span><b>Y</b>${functions[3]}</span></div>`,
  },
};
let open = packets.gears;
function openPacket(key) {
  open = packets[key];
  $("controls").innerHTML = open.controls();
  showPacket(open.bytes(), open.focus);
  $("view").innerHTML = open.view();
}
choices($("packets"), Object.fromEntries(Object.entries(packets).map(([key, p]) => [key, p.title])), "gears", openPacket);
$("controls").oninput = ({ target }) => {
  state[target.dataset.key] = Number(target.value);
  showPacket(open.bytes());
  $("view").innerHTML = open.view();
};
openPacket("gears");

// 3. Settings
const cabinet = $("drawers");
cabinet.innerHTML = drawers.map(d => `<button type="button" class="${d.kind}"><code>${d.tag}</code>${d.name}</button>`).join("");
function openDrawer(at) {
  const d = drawers[at];
  [...cabinet.children].forEach((button, i) => button.setAttribute("aria-pressed", i === at));
  $("drawer").innerHTML = `<h3>${d.name} <code>${d.tag}</code></h3><p class="marks"><span class="${d.kind}">${kinds[d.kind]}</span><span>${d.from}</span></p><p>${d.text}</p>`;
}
cabinet.onclick = event => {
  const button = event.target.closest("button");
  if (button) openDrawer([...cabinet.children].indexOf(button));
};
$("legend").innerHTML = Object.entries(kinds).map(([key, text]) =>
  `<li class="${key}"><b>${drawers.filter(d => d.kind === key).length}</b> ${text}</li>`).join("");
openDrawer(0);

// 4. A change
const showRequest = packet($("request"), $("request-note"), 7);
function change(x) {
  $("new-x").textContent = x;
  showRequest(changeRequest(x));
}
choices($("targets"), { "Front shift up": "Front shift up", "Front Shift Next": "Front Shift Next" }, "Front Shift Next", change);
change("Front Shift Next");
