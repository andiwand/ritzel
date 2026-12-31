// Shared by the app and design/build.mjs.
import { picture } from "./picture.js";

export const esc = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const paths = {
  bike: "M9 16a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 0 1 7.4 0ZM22.4 16a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 0 1 7.4 0ZM5.3 16l3.5-7h6.2l3.7 7M8.8 9l3.4 7 2.8-7M7.3 6.5h2.8M15 9l-.8-3h2.3",
  settings: "M4 7h9M19 7h1M4 17h1M11 17h9M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  backup: "M12 4v10M8 10.5l4 4 4-4M5 19h14",
  next: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const act = (action, label, kind = "", more = "") =>
  `<button type="button" class="${kind}" data-act="${action}" ${more}>${label}</button>`;

const roles = {
  rearDerailleur: "Rear derailleur", frontDerailleur: "Front derailleur",
  leftShifter: "Left shifter", rightShifter: "Right shifter", battery: "Battery",
};
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const functions = { frontUp: "Front up", frontDown: "Front down", rearUp: "Rear up", rearDown: "Rear down", none: "Nothing" };

// Every setting: its name, the choices, and where the demo profile keeps it.
export const settings = {
  leftX: { name: "Left, ribbed button", choices: functions, at: p => p.examples.buttons.leftX },
  leftY: { name: "Left, smooth button", choices: functions, at: p => p.examples.buttons.leftY },
  rightX: { name: "Right, ribbed button", choices: functions, at: p => p.examples.buttons.rightX },
  rightY: { name: "Right, smooth button", choices: functions, at: p => p.examples.buttons.rightY },
  mode: {
    name: "Shift mode", at: p => p.examples.activeMode,
    choices: { manual: "Manual", semiSynchronized: "Semi-synchronized", synchronized: "Synchronized" },
  },
  multi: { name: "Multi-shift", at: p => (p.settings.multiShift ? "on" : "off"), choices: { on: "On", off: "Off" } },
  speed: { name: "Shift speed", at: p => p.examples.shiftSpeed, choices: { slow: "Slow", normal: "Normal", fast: "Fast" } },
  limit: { name: "Gears per hold", at: p => String(p.examples.shiftLimit), choices: { 2: "2", 3: "3", all: "No limit" } },
  rear: { name: "Rear adjustment", at: p => p.settings.adjustment.rear, range: 16 },
  front: { name: "Front adjustment", at: p => p.settings.adjustment.front, range: 16 },
};
const profile = s => s.demo ? s.link.snapshot?.demoProfile : null;
export const valueOf = (s, key) => s.changes[key] ?? settings[key].at(profile(s));
export const show = (key, value) => settings[key].choices?.[value] ?? signed(value);

const modeText = {
  manual: "You shift front and rear yourself.",
  semiSynchronized: "When you change the front, the rear follows to keep the step small.",
  synchronized: "You only shift the rear. The front changes by itself when it should.",
};
const pages = {
  buttons: ["Buttons", s => `${show("rightX", valueOf(s, "rightX"))} and ${show("rightY", valueOf(s, "rightY")).toLowerCase()} on the right`],
  modes: ["Shift mode", s => show("mode", valueOf(s, "mode"))],
  multi: ["Multi-shift", s => (valueOf(s, "multi") === "on" ? `On, ${show("speed", valueOf(s, "speed")).toLowerCase()}` : "Off")],
  adjust: ["Fine adjustment", s => `Rear ${show("rear", valueOf(s, "rear"))}, front ${show("front", valueOf(s, "front"))}`],
};

const issues = {
  unsupported: ["This browser can't use Bluetooth", "Open this page in Chrome or Edge on Android, Windows or a Mac. You can try the demo here."],
  insecure: ["Bluetooth needs a secure page", "Open Ritzel over HTTPS."],
  permission: ["Bluetooth isn't allowed", "Allow Bluetooth for this page and for the browser, then try again."],
  wrongDevice: ["Unsupported device", "This device doesn't provide the expected Di2 gear reading."],
  timeout: ["The bike didn't answer", "Shift once to wake it, stay close, and close other apps that use it, such as E-TUBE."],
  connectionFailed: ["Couldn't connect", "Close other apps that use the bike, such as E-TUBE, and try again."],
};

export function start(s) {
  const available = s.support === "available";
  const issue = issues[s.link.issue] ?? issues[s.support];
  let notice = "";
  if (s.link.issue === "cancelled") {
    notice = "<b>No bike chosen.</b> If yours wasn't listed, close other apps that use it, such as E-TUBE.";
  } else if (issue) {
    notice = `<b>${issue[0]}.</b> ${issue[1]}`;
  }
  return `${notice ? `<p class="notice" role="status">${notice}</p>` : ""}
<div class="acts">${available ? act("connect", "Connect your bike", "main") : ""}${act("demo", "Try the demo bike", available ? "" : "main")}</div>
<p class="fine">Real connections are read-only and untested. Keep your bike stationary.</p>`;
}

const field = s => {
  const { rear, battery } = s.link.snapshot;
  const gear = s.gear ?? rear;
  return `<section class="field" aria-label="Gear">
<header><a class="brand" href="./"><img src="${s.icon ?? "icon.svg"}" width="30" height="30" alt="">Ritzel</a>${s.demo ? "<b class=\"tag\">Demo</b>" : ""}
<span class="mini">${gear ? `Gear ${gear.number}` : ""}${battery === null ? "" : `<i>${battery}%</i>`}</span></header>
${picture({ rear: gear })}
<div class="gear"><p aria-live="polite">${gear ? `<strong>${gear.number}</strong><span>of ${gear.count}<br>at the rear</span>` : s.link.status === "connected" ? "<span>Shift once to<br>see the gear</span>" : ""}</p>
${s.demo && gear ? `<div class="pair">${act("easier", icon("back"), "", `aria-label="Easier gear" title="Easier" ${gear.number === 1 ? "disabled" : ""}`)}${act("harder", icon("next"), "", `aria-label="Harder gear" title="Harder" ${gear.number === gear.count ? "disabled" : ""}`)}</div>` : ""}
${s.link.status === "connected" ? `<div class="charge ${battery !== null && battery <= 20 ? "low" : ""}"><strong>${battery === null ? "–" : `${battery}%`}</strong><i><b style="width:${battery ?? 0}%"></b></i><span>Battery</span></div>` : ""}</div>
</section>`;
};

function bikeTitle(battery, demo) {
  if (battery === null) return "Battery level unknown.";
  if (battery <= 20) return "Battery low.";
  return demo ? "Demo bike" : "Your bike";
}

function bike(s) {
  const { battery, model, firmware } = s.link.snapshot;
  const parts = profile(s)?.components ?? [{ role: "rearDerailleur", model, firmware }];
  const problem = ["invalidLength", "invalidValue"].includes(s.link.snapshot.problem);
  return `<h2 tabindex="-1">${bikeTitle(battery, s.demo)}</h2>
${problem ? '<p class="text" role="status">Invalid reading. Values shown may be out of date.</p>' : ""}
<ul class="card list">${parts.map(p => `<li><span>${roles[p.role]}<small>${p.model ? esc(p.model) : "Unknown model"}</small></span><span>${p.firmware ? esc(p.firmware) : "–"}</span></li>`).join("")}</ul>
${s.demo ? "" : "<p class=\"fine\">Only the rear derailleur is supported so far.</p>"}
<div class="acts">${act("disconnect", s.demo ? "Leave the demo" : "Disconnect")}</div>
${s.demo ? "" : "<p class=\"fine\">Disconnect when you're done, and check that the bike shifts before you ride.</p>"}`;
}

const list = s => `<h2 tabindex="-1">${profile(s) ? "Demo settings" : "Settings unavailable"}</h2>
${profile(s) ? "" : "<p class=\"text\">Ritzel can only show settings on the demo bike.</p>"}
<ul class="card rows">${Object.entries(pages).map(([key, [name, value]]) => `<li>${profile(s)
    ? act("open", `<span>${name}<small>${value(s)}</small></span>${icon("next")}`, "", `data-key="${key}"`)
    : `<div><span>${name}<small>Not read</small></span></div>`}</li>`).join("")}</ul>`;

function choices(s, key, labelFor = (_, label) => label, kind = "") {
  const selected = String(valueOf(s, key));
  return Object.entries(settings[key].choices).map(([value, label]) => {
    const on = selected === value;
    return act("set", labelFor(value, label), on ? `${kind} on`.trim() : kind,
      `data-key="${key}" data-value="${value}" aria-pressed="${on}"`);
  }).join("");
}

const choice = (s, key) =>
  `<fieldset class="card pick"><legend>${settings[key].name}</legend><div>${choices(s, key)}</div></fieldset>`;

function modes(s) {
  const slots = Object.entries(profile(s).settings.modes);
  const buttons = choices(s, "mode", (value, label) => {
    const slot = slots.find(([, mode]) => mode === value)?.[0];
    return `<span>${label}${slot ? ` <em>${slot}</em>` : ""}<small>${modeText[value]}</small></span>`;
  }, "card");
  return `<div class="modes">${buttons}</div>`;
}

function buttonSelect(s, key, ribbed) {
  const selected = valueOf(s, key);
  const options = Object.entries(functions).map(([value, label]) =>
    `<option value="${value}"${selected === value ? " selected" : ""}>${label}</option>`).join("");
  return `<label><span class="key${ribbed ? " gold" : ""}">${ribbed ? "Ribbed" : "Smooth"}</span>
<select id="${s.id ?? ""}${key}" data-key="${key}" aria-label="${settings[key].name}">${options}</select></label>`;
}

// Mirror the right shifter for the left hand.
const shifter = (s, side) => `<div class="card shifter"><h3>${side === "left" ? "Left" : "Right"}</h3><svg viewBox="26 20 118 140" aria-hidden="true"><g${side === "left" ? " transform=\"matrix(-1 0 0 1 170 0)\"" : ""}>
<path class="tape" d="M0 61C28 57 43 68 52 87C66 112 64 122 48 133C36 141 20 145 0 149"/><path class="turns" d="M0 61C28 57 43 68 52 87C66 112 64 122 48 133C36 141 20 145 0 149"/>
<path class="lever" d="M112 76L125 72C126.5 88 125 98 121 112C117 128 114 138 116 150C117 156 113 157 110 153L106 147C110 140 112 128 114 116C117 102 116 90 112 76Z"/>
<path class="glint" d="M121 80C122 94 119 108 115 122"/>
<path class="smooth" d="M110.5 98L106.5 105L96 114C94.5 116 94.5 121 97 127L105.5 144.5C106.3 146 107.2 145.5 107.8 144L108.6 141C105 135 104.5 124 105.8 113Z"/>
<path class="ribbed" d="M113 95C116 96 117.5 99 117 103C116 116 113 130 110 139C109 141.5 107.5 141 106.8 138.5C105 130 105.5 117 108 106C109 101 110.5 97 113 95Z"/>
<path class="ribs" d="M109 109L115.5 104M108 115L115 109.5M107.5 121L114 115.5M107.3 127L113 121.5M107.5 133L111.7 128"/>
<path class="hood" d="M37 58L62 58C79 57 88 53 94 47C101 40 102 31 109 27.5C115 24 124 26 133 31C139 34.5 140 39 137.5 45L126 73C121 76 117 79 112 78L103 82.5C95 86 84 84 79 88C75 91 75.5 94 75 98C66 97 60 93 55 88C48 82 41 75 38.5 69C37 65 36 61 37 58Z"/>
<path class="front" d="M137.5 45L126 73C123 75 121 70 115 64.5C119 54 122 46 128 43.5C131 42.5 135 43 137.5 45Z"/>
<path class="crease" d="M62 62C80 62 91 56 98 48M101 79L113 64.5C119 66 122 70 124 74"/><circle class="pivot" cx="115" cy="71.5" r="3"/></g></svg>
${buttonSelect(s, side + "X", true)}${buttonSelect(s, side + "Y", false)}</div>`;

function scale(s, key) {
  const value = valueOf(s, key);
  const { range, name } = settings[key];
  const step = by => {
    const next = value + by;
    const label = by < 0 ? "down" : "up";
    return act("set", by < 0 ? "−" : "+", "",
      `data-key="${key}" data-step="${by}" data-value="${next}" aria-label="${name}, one step ${label}" ${Math.abs(next) > range ? "disabled" : ""}`);
  };
  const ticks = Array.from({ length: 2 * range + 1 }, (_, index) => {
    const n = index - range;
    return `<i class="${n === value ? "on" : n === 0 ? "zero" : ""}"></i>`;
  }).join("");
  return `<div class="card adjust"><span>${key === "rear" ? "Rear derailleur" : "Front derailleur"}</span>
<div>${step(-1)}<strong>${signed(value)}</strong>${step(1)}</div>
<div class="ticks" aria-hidden="true">${ticks}</div></div>`;
}

const details = {
  buttons: s => `<p class="text">What each button does when you press it.</p><div class="shifters">${shifter(s, "left")}${shifter(s, "right")}</div>`,
  modes,
  multi: s => `<p class="text">Hold a button to shift several gears at once.</p>${choice(s, "multi")}${valueOf(s, "multi") === "on" ? choice(s, "speed") + choice(s, "limit") : ""}`,
  adjust: s => `<p class="text">Move the demo derailleur one step at a time.</p>${scale(s, "rear")}${scale(s, "front")}`,
};

const backup = s => `<h2 tabindex="-1">A copy before every change.</h2>
<p class="text">Before any change, Ritzel will save all settings on your device. Backups will exclude passkeys and serial numbers.</p>
<div class="card soon"><b>Not possible yet</b><p>${s.demo ? "Demo settings are examples and can't be backed up." : "Ritzel can't read the settings of your bike yet."}</p></div>`;

const change = s => {
  if (!s.pending || !profile(s)) return "";
  const { key, from, to, done } = s.pending;
  return `<div class="shade" data-act="cancel"></div><div class="change" role="dialog" aria-modal="true" aria-label="${settings[key].name}"><h3 tabindex="-1">${done ? "Demo setting changed" : settings[key].name}</h3>
<p class="swap"><span>${done ? "Before" : "Now"}<b>${show(key, from)}</b></span>${icon("arrow")}<span>${done ? "Now" : "Proposed"}<b class="new">${show(key, to)}</b></span></p>
<div class="acts">${done ? act("keep", "Keep it", "main") + act("undo", "Put it back") : act("write", "Change it", "main") + act("cancel", "Leave it")}</div>
<p class="fine">Demo only. Changes reset when you leave.</p></div>`;
};

const wait = s => `<h2 tabindex="-1">${s.link.status === "connecting" ? "Connecting to your bike." : "Choose your bike."}</h2>
<p class="text">${s.link.status === "connecting" ? "This can take a few seconds. Stay close to it." : "Your browser shows a list of what's nearby. Pick your own bike there."}</p><div class="acts">${act("disconnect", "Stop")}</div>`;
const trouble = s => {
  const [title, text] = s.link.status === "lost" ? ["Connection lost", "The bike may be asleep or too far away. Check that it shifts before you ride."] : issues[s.link.issue] ?? issues.connectionFailed;
  return `<h2 tabindex="-1">${title}.</h2><p class="text">${text}</p><div class="acts">${act("again", "Connect again", "main")}${act("disconnect", "Back to the start")}</div>`;
};

const tabs = { bike: ["Bike", bike], settings: ["Settings", list], backup: ["Backup", backup] };

function content(s) {
  const { status } = s.link;
  if (status === "lost" || status === "failed") return trouble(s);
  if (status !== "connected") return wait(s);
  if (!s.detail || !profile(s)) return tabs[s.tab][1](s);
  return `${act("close", `${icon("back")}Settings`, "up")}
<h2 tabindex="-1">${pages[s.detail][0]}</h2>${details[s.detail](s)}`;
}

function navigation(tab) {
  const buttons = Object.entries(tabs).map(([key, [name]]) => {
    const current = tab === key;
    return act("tab", icon(key) + name, current ? "on" : "",
      `data-key="${key}"${current ? ' aria-current="page"' : ""}`);
  });
  return `<nav class="tabs" aria-label="Ritzel">${buttons.join("")}</nav>`;
}

export function app(s) {
  const live = s.link.status === "connected";
  const size = live && s.tab !== "bike" ? "small" : "";
  return `<div class="screen ${size} ${live ? "live" : "off"}">${field(s)}
<main class="sheet"><div>${content(s)}</div></main>
${live ? navigation(s.tab) + change(s) : ""}</div>`;
}
