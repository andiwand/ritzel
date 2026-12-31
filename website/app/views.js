// The screens as plain functions from state to HTML. No Bluetooth and no DOM here, so that the design page
// (design/build.mjs) draws the very same screens.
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
const profile = s => s.link.snapshot?.demoProfile ?? null;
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
  unsupported: ["This browser can't use Bluetooth", "Open this page in Chrome or Edge on Android, Windows or a Mac. The demo bike works everywhere."],
  insecure: ["Bluetooth needs a secure page", "Open Ritzel through its https address."],
  permission: ["Bluetooth isn't allowed", "Allow Bluetooth for this page and for the browser, then try again."],
  wrongDevice: ["This doesn't look like a Di2 we know", "The device doesn't offer the gear reading Ritzel looks for."],
  timeout: ["The bike didn't answer", "Shift once to wake it, stay close, and close other apps that use it, such as E-TUBE."],
  connectionFailed: ["That didn't work", "Close other apps that use the bike, such as E-TUBE, and try again."],
};

export function start(s) {
  const issue = s.link.issue === "cancelled" ? null : issues[s.link.issue] ?? (s.support === "available" ? null : issues[s.support]);
  return `${issue ? `<p class="notice" role="status"><b>${issue[0]}.</b> ${issue[1]}</p>` : s.link.issue === "cancelled" ? `<p class="notice" role="status"><b>No bike chosen.</b> If yours wasn't listed, close other apps that use it, such as E-TUBE.</p>` : ""}
<div class="acts">${s.support === "available" ? act("connect", "Connect your bike", "main") : ""}${act("demo", "Try the demo bike", s.support === "available" ? "" : "main")}</div>
<p class="fine">Today it shows the gear, battery, model and firmware. It can't read or change settings yet, and it hasn't been tried on a real bike.</p>`;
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

const level = b => (b === null ? "The bike hasn't told its battery level." : b <= 20 ? "Charge before you ride." : b <= 40 ? "Enough for now." : "Plenty in the battery.");

function bike(s) {
  const { battery, model, firmware } = s.link.snapshot;
  const parts = profile(s)?.components ?? [{ role: "rearDerailleur", model, firmware }];
  return `<h2 tabindex="-1">${level(battery)}</h2>
<ul class="card list">${parts.map(p => `<li><span>${roles[p.role]}<small>${p.model ? esc(p.model) : "Model not told"}</small></span><span>${p.firmware ? esc(p.firmware) : "–"}</span></li>`).join("")}</ul>
${s.demo ? "" : "<p class=\"fine\">The other components come once Ritzel can read them.</p>"}
<div class="acts">${act("disconnect", s.demo ? "Leave the demo" : "Disconnect")}</div>
${s.demo ? "" : "<p class=\"fine\">Disconnect when you're done, and check that the bike shifts before you ride.</p>"}`;
}

const list = s => `<h2 tabindex="-1">${profile(s) ? "How it's set." : "Not readable yet."}</h2>
${profile(s) ? "" : "<p class=\"text\">Ritzel can't read the settings of a real bike yet. You can see how it will look with the demo bike.</p>"}
<ul class="card rows">${Object.entries(pages).map(([key, [name, value]]) => `<li>${profile(s)
    ? act("open", `<span>${name}<small>${value(s)}</small></span>${icon("next")}`, "", `data-key="${key}"`)
    : `<div><span>${name}<small>Not read</small></span></div>`}</li>`).join("")}</ul>`;

const choice = (s, key) => `<fieldset class="card pick"><legend>${settings[key].name}</legend><div>${Object.entries(settings[key].choices).map(([value, label]) =>
  act("set", label, String(valueOf(s, key)) === value ? "on" : "", `data-key="${key}" data-value="${value}" aria-pressed="${String(valueOf(s, key)) === value}"`)).join("")}</div></fieldset>`;

// One shifter from the side, as it sits on the bar: the ribbed button right behind the brake lever and the
// smooth one behind that. Drawn for the right hand and mirrored for the left.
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
${["X", "Y"].map((b, i) => { const key = side + b; return `<label><span class="${i ? "key" : "key gold"}">${i ? "Smooth" : "Ribbed"}</span><select id="${s.id ?? ""}${key}" data-key="${key}" aria-label="${settings[key].name}">${Object.entries(functions).map(([v, n]) => `<option value="${v}" ${valueOf(s, key) === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>`; }).join("")}</div>`;

const scale = (s, key) => {
  const value = valueOf(s, key);
  return `<div class="card adjust"><span>${key === "rear" ? "Rear derailleur" : "Front derailleur"}</span><div>${act("set", "−", "", `data-key="${key}" data-value="${value - 1}" aria-label="One step down" ${value <= -settings[key].range ? "disabled" : ""}`)}<strong>${signed(value)}</strong>${act("set", "+", "", `data-key="${key}" data-value="${value + 1}" aria-label="One step up" ${value >= settings[key].range ? "disabled" : ""}`)}</div>
<div class="ticks" aria-hidden="true">${Array.from({ length: 17 }, (_, i) => i - 8).map(i => `<i class="${i === Math.max(-8, Math.min(8, value)) ? "on" : i === 0 ? "zero" : ""}"></i>`).join("")}</div></div>`;
};

const details = {
  buttons: s => `<p class="text">What each button does when you press it.</p><div class="shifters">${shifter(s, "left")}${shifter(s, "right")}</div>`,
  modes: s => `<div class="modes">${Object.entries(settings.mode.choices).map(([value, label]) => { const on = valueOf(s, "mode") === value; const slot = Object.entries(profile(s).settings.modes).find(([, m]) => m === value)?.[0]; return act("set", `<span>${label}${slot ? ` <em>${slot}</em>` : ""}<small>${modeText[value]}</small></span>`, `card ${on ? "on" : ""}`, `data-key="mode" data-value="${value}" aria-pressed="${on}"`); }).join("")}</div>`,
  multi: s => `<p class="text">Hold a button to shift several gears at once.</p>${choice(s, "multi")}${valueOf(s, "multi") === "on" ? choice(s, "speed") + choice(s, "limit") : ""}`,
  adjust: s => `<p class="text">Moves a derailleur in tiny steps, when the chain rattles. Go one step at a time and try it.</p>${scale(s, "rear")}${scale(s, "front")}`,
};

const backup = s => `<h2 tabindex="-1">A copy before every change.</h2>
<p class="text">Before Ritzel may change anything, it has to read all settings and save them in one file on your device. The file leaves out passkeys and serial numbers.</p>
<div class="card soon"><b>Not possible yet</b><p>${s.demo ? "The demo bike's settings are examples, so there is nothing worth saving." : "Ritzel can't read the settings of your bike yet."}</p></div>`;

const change = s => {
  if (!s.pending) return "";
  const { key, from, to, done } = s.pending;
  return `<div class="shade" data-act="cancel"></div><div class="change" role="dialog" aria-modal="true" aria-label="${settings[key].name}"><h3 tabindex="-1">${done ? "Changed and read back" : settings[key].name}</h3>
<p class="swap"><span>${done ? "Before" : "Now"}<b>${show(key, from)}</b></span>${icon("arrow")}<span>${done ? "On the bike" : "Then"}<b class="new">${show(key, to)}</b></span></p>
<div class="acts">${done ? act("keep", "Keep it", "main") + act("undo", "Put it back") : act("write", "Change it", "main") + act("cancel", "Leave it")}</div>
<p class="fine">This is the demo bike. Nothing is sent anywhere.</p></div>`;
};

const wait = s => `<h2 tabindex="-1">${s.link.status === "connecting" ? "Connecting to your bike." : "Choose your bike."}</h2>
<p class="text">${s.link.status === "connecting" ? "This can take a few seconds. Stay close to it." : "Your browser shows a list of what's nearby. Pick your own bike there."}</p><div class="acts">${act("disconnect", "Stop")}</div>`;
const trouble = s => {
  const [title, text] = s.link.status === "lost" ? ["The connection is gone", "The bike may be asleep or too far away. Check that it shifts before you ride."] : issues[s.link.issue] ?? issues.connectionFailed;
  return `<h2 tabindex="-1">${title}.</h2><p class="text">${text}</p><div class="acts">${act("again", "Connect again", "main")}${act("disconnect", "Back to the start")}</div>`;
};

const tabs = { bike: ["Bike", bike], settings: ["Settings", list], backup: ["Backup", backup] };

export function app(s) {
  const { status } = s.link;
  const live = status === "connected";
  const page = s.detail && profile(s) ? s.detail : null;
  const body = !live ? (status === "lost" || status === "failed" ? trouble(s) : wait(s))
    : page ? `${act("close", `${icon("back")}Settings`, "up")}<h2 tabindex="-1">${pages[page][0]}</h2>${details[page](s)}` : tabs[s.tab][1](s);
  return `<div class="screen ${live && s.tab !== "bike" ? "small" : ""} ${live ? "live" : "off"}">${field(s)}
<main class="sheet"><div>${body}</div></main>
${live ? `<nav class="tabs" aria-label="Ritzel">${Object.entries(tabs).map(([key, [name]]) => act("tab", icon(key) + name, s.tab === key ? "on" : "", `data-key="${key}" ${s.tab === key ? "aria-current=\"page\"" : ""}`)).join("")}</nav>` : ""}${change(s)}</div>`;
}
