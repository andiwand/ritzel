// Shared by the app and design/build.mjs.
import { checked, firmwareStatus, releases } from "./firmware.js";
import { assigned, buttonKeys, cassettes, paired, preview, profile, profileLabel, ratio, settings, shiftPoints, show, storageKey, unread, valueOf } from "./demo.js";
import { backupIssue, buttonRecovery, operationRows } from "./backup.js";
import { compareObservations, isLive, isSettings, isUnitRead, paddles } from "./observations.js";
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
const modeText = {
  manual: "You shift front and rear yourself.",
  semiSynchronized: "When you change the front, the rear follows to keep the step small.",
  synchronized: "You only shift the rear. The front changes by itself when it should.",
};
const pages = {
  buttons: ["Buttons", s => unread(s).length ? "Press each shifter to load" : `${show("rightX", valueOf(s, "rightX"))} and ${show("rightY", valueOf(s, "rightY")).toLowerCase()} on the right`],
  drivetrain: ["Drivetrain", s => `${show("rings", valueOf(s, "rings"))} · ${show("cassette", valueOf(s, "cassette"))}`],
  modes: ["Shift mode", s => modeName(s, valueOf(s, "mode"))],
  multi: ["Multi-shift", s => (valueOf(s, "multi") === "on" ? `On, ${show("speed", valueOf(s, "speed")).toLowerCase()}` : "Off")],
  wireless: ["Wireless", s => show("wireless", valueOf(s, "wireless"))],
  maintenance: ["Maintenance", () => "Shifters and error log"],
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

const leverNote = "Missing ST-R7170 versions? Load both levers under Switch in Cyclist, then reopen Update. Lever updates require a wired connection.";
const firmwareNote = `Offline list checked ${checked}. Confirm versions and update in E-TUBE PROJECT Cyclist.`;

export const updatePanel = `<details class="versions updates"><summary>Plan or verify a firmware update</summary>
<p>Choose a timestamped backup from this bike. Optionally add a Ritzel firmware inventory from a local Cyclist APK.
To verify an update, choose the saved check and a newer Cyclist reading.</p>
<p>Ritzel cannot install or recover firmware. Use E-TUBE on a stationary bike.</p>
<details><summary>Find and inspect firmware files</summary>
<p>In Cyclist, the download icon on Update checks for files. Downloads stay inside the app.
In E-TUBE PROJECT Professional for Windows use Setting / Help → Latest version check.
On some V5 installations, look in <code>%ProgramData%\\E-TUBE PROJECT Professional V5\\FW</code>.</p>
<p>Select original .dat files or their folder. Leave Shimano’s files in place.
Ritzel checks their headers and compares known files with Cyclist 5.4.8. A matching version cannot establish compatibility.</p>
<input data-images type="file" multiple accept=".dat" aria-label="Local firmware images">
<button type="button" data-folder hidden>Check a firmware folder</button>
<div role="status" data-images-result></div></details>
<details><summary>Wiring and USB adapter check</summary>
<p>For a lever, connect the SM-PCE02 directly to that unit or through the wired bike network.
With Cyclist, wire the lever to the battery or junction and use Bluetooth to the rear derailleur.</p>
<p>Choose your SM-PCE02. Ritzel checks the browser’s device information without opening the port,
then asks the browser to forget the device.</p>
<button type="button" data-wired="serial" hidden>Check serial port</button>
<button type="button" data-wired="usb" hidden>Check USB device</button>
<p role="status" data-adapter></p></details>
<input data-update type="file" multiple accept=".json,application/json" aria-label="Firmware review files">
<div role="status"></div></details>`;

function firmwareCheck() {
  const rows = [...releases].map(([model, version]) =>
    `<label><span>${model}<small>Listed · ${version}</small></span>
<input type="text" data-model="${model}" aria-label="${model} firmware" maxlength="11" autocomplete="off" placeholder="x.y.z">
<output></output></label>`);
  return `<details class="versions"><summary>Check firmware without connecting</summary>
<p>Enter the component versions from E-TUBE. Leave Bluetooth LE firmware out. Nothing is saved.</p>
${rows.join("")}<p>${leverNote}</p><p>${firmwareNote}</p></details>`;
}

// Ticks stay in the page. Only the button steps mention the shifters.
function changeGuide() {
  const step = (text, kind = "") => `<li class="${kind}"><label><input type="checkbox"><span>${text}</span></label></li>`;
  const kind = (value, name, more = "") =>
    `<label><input type="radio" name="guide" value="${value}"${more}><span>${name}</span></label>`;
  return `<details class="versions guide"><summary>Change a setting on your bike</summary>
<p>Ritzel only reads here. Make the change in E-TUBE PROJECT Cyclist and tick off each step.</p>
<fieldset><legend>What do you want to change?</legend>${kind("buttons", "Buttons", " checked")}${kind("other", "Another setting")}</fieldset>
<ol>${step("Put the bike on a stand and check that it shifts.")}
${step("Note the current value, or save a partial backup below.")}
${step("Disconnect other bike apps, shift once to wake the bike and connect in Cyclist. Shifting may pause.")}
${step("Open Customize → Switch. When Cyclist asks, <b>press one paddle on the left shifter and one on the right</b>. Wait for both to load.", "buttons")}
${step("Open the setting under Customize and wait for its current value.", "other")}
${step("Change one button and apply it. When Cyclist asks, <b>hold a paddle on the shifter you changed</b>.", "buttons")}
${step("Change one value and apply it.", "other")}
${step("Disconnect and connect again. Press both shifters again and compare all four buttons.", "buttons")}
${step("Disconnect, connect again and compare the value.", "other")}
${step("Disconnect and check that the bike shifts before you ride.")}</ol>
<p>Interrupted or unsure? Read the setting again before you repeat a change.</p></details>`;
}

export function backupPanel(backup, readback, choices) {
  const recovery = buttonRecovery(backup, readback);
  const fields = [...new Set(choices.map(change => change.field))];
  const options = fields.map(field =>
    `<option value="${esc(field)}">${field === "Interval" ? "Multi-shift interval" : esc(field)}</option>`).join("");
  const sources = backup.observations.map(r => `${esc(r.source)} · ${esc(r.capturedAt ?? r.date)}`);
  return `<p><b>Backup of 23 visible fields</b></p>
<p>${sources.join("<br>")}</p>
<p>The backup excludes active mode, gear position control, separate up and down limits, and pairing data. Automatic restore is unavailable.</p>
${options ? `<div class="trial">
<b>${readback ? "Check a new reading" : "Rehearse a change offline"}</b>
<label>Setting<select data-field>${options}</select></label>
<label>Proposed value<select data-proposal></select></label>
<small data-note></small>
${recovery ? `<p data-recovery>${esc(recovery)}</p>` : ""}
<button type="button" class="main" data-trial>${readback ? "Check readback" : "Change a copy"}</button>
<button type="button" data-restore hidden>Undo on copy</button>
<p role="status" data-result></p>
<small>${readback ? "The table compares the backup with the selected reading." : "Only the in-memory copy changes. Open a backup and a fresh Cyclist file together to check a real reading."}</small>
</div>` : ""}`;
}

export function backupActions(records) {
  if (records.some(isLive) || records.some(isSettings)) return "";
  const issue = backupIssue(records);
  return issue ? `<p>${issue}</p>` : `<p>Save both readings in one file. This covers the visible fields only.</p>
<button type="button" class="main" data-save-backup>Save partial backup</button>
<p>Reopen the saved file to rehearse a change.</p>`;
}

export function trialReview({ before, live, after, rows, changed, differences, missing, recovery, total }) {
  const matches = differences.length === 0 && missing.length === 0;
  const headings = ["Before", "Live", "Recheck"];
  const times = [before, live, after].map((record, i) =>
    `${headings[i]} · ${esc(record.capturedAt.replace("T", " "))}`);
  const buttons = rows.map(({ name, values }) =>
    `<tr${new Set(values).size > 1 ? ' class="different"' : ""}><th scope="row">${name}</th>${values.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`);
  const changes = differences.map(({ name, values }) =>
    `<p>${name} · Original ${esc(values[0])} · Recheck ${esc(values[1])}</p>`);
  return `<h3>Paddle check</h3>
<p>${changed.length ? `${changed.join(", ")} differed during the live check.` : "All four live functions matched."}</p>
<table><thead><tr><th scope="col">Button</th>${headings.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead>
<tbody>${buttons.join("")}</tbody></table>
<p><b>${matches ? `All ${total} Cyclist fields matched on recheck.` : "Recheck needs attention."}</b></p>
${changes.join("")}${missing.length ? `<p>Missing on recheck · ${missing.join(", ")}</p>` : ""}
${matches ? "" : `<p>${esc(recovery ?? "Reconnect in Cyclist and read the settings again before making any changes.")}</p>`}
<small>${times.join("<br>")}</small>
<p>Use files from the same bike. Live taps show only the four paddle functions. These files cannot identify which app changed a setting.</p>`;
}

function headings(records, labels) {
  return records.map((r, i) => `<th scope="col">${esc(labels[i] ?? r.source)}<br>${esc(r.date)}${r.capturedAt ? `<br>${esc(r.capturedAt.slice(11))}` : ""}</th>`).join("");
}

function unitSummary(rows, before) {
  const multi = rows.filter(row => ["Interval", "Multi-shift limits", "Multi-shift mask"].includes(row.name));
  const agreed = multi.every(row => row.status === "Same");
  let note = agreed ? "Both reads agree on the interval, switch mask and both limits." :
    "The multi-shift readings differ or are incomplete.";
  if (before && agreed) {
    const [up, down] = multi.find(row => row.name === "Multi-shift limits").values[0].split(" / ");
    const visible = before.readings.Limit.replace(" gears", "");
    note += ` Cyclist shows ${visible}. Up is ${up} and down is ${down}.`;
    if (up !== visible) note += " The up limit differs from Cyclist.";
  }
  return `<p>${esc(note)}</p>`;
}

export function operationPanel(operation, after) {
  const rows = operationRows(operation, after);
  const differences = rows.filter(r => r.saved !== r.current);
  const body = rows.map(({ name, saved, current }) =>
    `<tr${after && current !== saved ? ' class="different"' : ""}><th scope="row">${name}</th>` +
    `<td>${esc(saved)}</td><td>${esc(current ?? "–")}</td></tr>`).join("");
  const message = !after ? "Add one later reading from the same source to check recovery." :
    !differences.length ? "Every listed value matches. Check the other settings in Cyclist and confirm normal shifting." :
    "Values differ or are missing. Stop changes. Read the group in Cyclist and compare with the saved values before restoring.";
  return `<h3>${esc(operation.group)} · partial backup</h3>
<p>${operation.samples.map(r => esc(r.capturedAt)).join(" · ")}</p>
<table><thead><tr><th>Setting</th><th>Saved</th><th>Later</th></tr></thead><tbody>${body}</tbody></table>
<p>${message}</p><p>Only these fields were compared. The file cannot verify bike identity or authorize a write.</p>`;
}

export function pairReview([before, first, second]) {
  const direct = isSettings(first);
  const units = isUnitRead(first);
  const labels = units ? ["Backup", "Rear 1", "Rear 2"] :
    direct ? ["Backup", "Setup 1", "Setup 2"] : ["Backup", "Reading", "Recheck"];
  const rows = compareObservations([first, second]);
  const shared = rows.filter(row => before.readings[row.name] != null);
  const summary = index => {
    const changed = shared.filter(row => row.values[index] != null && row.values[index] !== before.readings[row.name]);
    const missing = shared.filter(row => row.values[index] == null).length;
    const matches = shared.length - missing - changed.length;
    const names = changed.map(row => row.name).join(", ");
    return `<p><b>${labels[index + 1]} · ${matches} of ${shared.length} match the backup.</b>` +
      (names ? ` Different · ${esc(names)}.` : "") + (missing ? ` Missing · ${missing}.` : "") + "</p>";
  };
  const body = rows.map(({ name, values, status }) => {
    const original = before.readings[name];
    const different = status === "Different" || (original != null && values.some(v => v != null && v !== original));
    const cells = [original, ...values].map(v => `<td>${esc(v ?? "–")}</td>`).join("");
    return `<tr${different ? ' class="different"' : ""}><th scope="row">${name}</th>${cells}</tr>`;
  });
  const repeated = rows.filter(row => row.status === "Same").length;
  const note = direct
    ? `${repeated} of ${rows.length} Di2 fields agree across both reads. Only ${shared.length} fields overlap with Cyclist. Limits are up / down. These readings are provisional.`
    : "Only visible Cyclist fields are checked. Hidden settings and the active mode remain unknown.";
  return `<h3>${units ? "Rear derailleur replies" : direct ? "Setup readings" : "Change and restore"}</h3>
${summary(0)}${summary(1)}
${units ? unitSummary(rows, before) : ""}
<table><thead><tr><th scope="col">Setting</th>${headings([before, first, second], labels)}</tr></thead>
<tbody>${body.join("")}</tbody></table>
<p>${note} A dash means no reading. Use files from the same bike.</p>`;
}

export function observationTable(records, labels = []) {
  const live = records.some(isLive);
  const checks = compareObservations(records).filter(row => !live || paddles.includes(row.name));
  const count = status => checks.filter(row => row.status === status).length;
  const direct = records.some(isSettings);
  const noOverlap = direct && records.length === 2 && count("Unknown") === checks.length;
  const summary = noOverlap ? "No shared readings to compare." : records.length === 2
    ? `${count("Same")} same · ${count("Different")} different · ${count("Unknown")} unknown`
    : `${checks.length - count("Unknown")} of ${checks.length} readings available`;
  const rows = checks.map(({ name, values, status }) =>
    `<tr${status === "Different" ? ' class="different"' : ""}><th scope="row">${name}</th>${values.map(v => `<td>${esc(v ?? "–")}</td>`).join("")}<td>${status}</td></tr>`);
  const table = `<p><b>${summary}</b></p>
<table><thead><tr><th scope="col">Reading</th>${headings(records, labels)}<th scope="col">Check</th></tr></thead>
<tbody>${rows.join("")}</tbody></table>`;
  if (direct) {
    if (records.some(isUnitRead)) {
      return table + (records.length === 2 && records.every(isUnitRead) ? unitSummary(checks) : "") +
        "<p>Provisional rear derailleur replies. Limits are up / down. The switch mask shows raw bits. These files cannot verify a restore.</p>";
    }
    const battery = checks.some(row => row.name.startsWith("Battery ") && row.values.some(v => v !== null));
    return table + "<p>Provisional Di2 readings. Compare gearing, interval, adjustments and wireless mode with Cyclist. The mask shows raw switch bits. Paired limits are up / down.</p>" +
      (battery ? "<p>Battery tags show raw values. Use the bike’s standard Bluetooth reading for charge.</p>" : "");
  }
  if (live) return table + "<p>Live functions only. Compare readings from the same bike. This cannot verify saved settings.</p>";
  return `${table}
<p>S1 and S2 show previews. The active mode and full settings are unknown.</p>
<p>${records.length === 1 ? leverNote + " " + firmwareNote :
    labels[1] === "Copy" ? "The copy is temporary. The saved backup stays unchanged." :
    "Check that both files belong to the same bike. Open one file to check firmware."}</p>`;
}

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
<p class="fine">Read-only Bluetooth. Keep your bike stationary and disconnect E-TUBE first.</p>
${changeGuide()}
${firmwareCheck()}
${updatePanel}
<details class="versions observations"><summary>Back up or compare Cyclist readings</summary>
<p>Open two matching Cyclist readings to save a partial backup. Compare it with Di2 settings, live paddles or another Cyclist reading from the same bike. Files stay on this device.</p>
<p>To check a restore, open the backup with two later Cyclist readings. For a partial backup, add two later rear or paddle readings. Reopen a saved group with one newer reading to check recovery.</p>
<input type="file" aria-label="Bike readings and backups" accept=".json,application/json" multiple data-observations>
<div data-records></div></details>
<details class="versions observations service"><summary>Gear use and fault history</summary>
<p>Open a Ritzel maintenance file or start a local record. Copy fault codes from Cyclist. Browser warnings stay separate.</p>
<input type="file" aria-label="Maintenance record" accept=".json">
<div data-history></div>
<div class="trial"><label>Date<input type="date"></label><label>Fault code<input type="text" maxlength="7" autocomplete="off"></label>
<button data-add>Add code</button> <button disabled data-export>Download record</button>
<p role="status"></p></div></details>`;
}

function gearButtons(s, gear) {
  function arrow(action, reading, iconName, label) {
    const next = preview(s, reading);
    const disabled = next.number === gear.number && !!next.large === !!gear.large;
    return act(action, icon(iconName), "", `aria-label="${label} gear" title="${label}" ${disabled ? "disabled" : ""}`);
  }
  return `<div class="pair">${arrow("easier", "rearDown", "back", "Easier")}${arrow("harder", "rearUp", "next", "Harder")}</div>`;
}

const field = s => {
  const { rear, battery } = s.link.snapshot;
  const gear = s.gear ?? rear;
  return `<section class="field" aria-label="Gear">
<header><a class="brand" href="./"><img src="${s.icon ?? "icon.svg"}" width="30" height="30" alt="">Ritzel</a>${s.demo ? "<b class=\"tag\">Demo</b>" : ""}
<span class="mini">${gear ? `Gear ${gear.number}` : ""}${battery === null ? "" : `<i>${battery}%</i>`}</span></header>
${picture({ rear: gear, cassette: profile(s) ? cassettes[valueOf(s, "cassette")] : null })}
<div class="gear"><p aria-live="polite">${gear ? `<strong>${gear.number}</strong><span>of ${gear.count}<br>at the rear</span>` : s.link.status === "connected" ? "<span>Shift once to<br>see the gear</span>" : ""}</p>
${profile(s) && gear ? gearButtons(s, gear) : ""}
${s.link.status === "connected" ? `<div class="charge ${battery !== null && battery <= 20 ? "low" : ""}"><strong>${battery === null ? "–" : `${battery}%`}</strong><i><b style="width:${battery ?? 0}%"></b></i><span>Battery</span></div>` : ""}</div>
</section>`;
};

function bikeTitle(battery, demo) {
  if (battery === null) return "Battery level unknown.";
  if (battery <= 20) return "Battery low.";
  return demo ? "Demo bike" : "Your bike";
}

function component({ role, model, firmware }, demo) {
  const status = demo ? firmwareStatus(model, firmware) : "Bluetooth LE firmware";
  return `<li><span>${roles[role]}<small>${model ? esc(model) : "Unknown model"}</small></span>
<span>${firmware ? esc(firmware) : "–"}<small class="${status.startsWith("Newer") ? "newer" : ""}">${status}</small></span></li>`;
}

function gearSummary(s) {
  const { number, large = false } = s.gear ?? s.link.snapshot.rear;
  const ring = valueOf(s, "rings").split("-")[large ? 0 : 1];
  const cog = cassettes[valueOf(s, "cassette")][number - 1];
  return `<p class="fine" role="status">${show("mode", valueOf(s, "mode"))} · ${ring} × ${cog} teeth · Ratio ${ratio(s, large, number).toFixed(2)}</p>`;
}

function cellRow(side, level) {
  const label = { low: "Low", medium: "Medium", high: "High" }[level] ?? "Unknown";
  return `<li><span>${side} shifter battery</span><span>${esc(label)}</span></li>`;
}

function frontPosition(front, rear) {
  if (!front) return "";
  const ring = front.count === 2 && rear?.count === 12 ? ["", "small", "large"][front.number] : null;
  return `<p class="fine" role="status">Reported front position · ${front.number} of ${front.count}${ring ? ` (${ring})` : ""}</p>`;
}

function gearLabels({ shiftMode, chainrings, cassette }) {
  const labels = [["Mode", shiftMode], ["Chainrings", chainrings], ["Cassette", cassette]]
    .filter(([, value]) => value)
    .map(([name, value]) => name + " " + esc(value));
  return labels.length ? `<p class="fine">Provisional · ${labels.join(" · ")}</p>` : "";
}

function diagnostics({ visits, warnings, levels }) {
  const rows = visits[0].map((small, i) => [i + 1, small, visits[1][i]]).filter(([, a, b]) => a || b);
  const usage = !rows.length ? "Waiting for both gear positions." :
    `<table><thead><tr><th>Rear</th><th>Small</th><th>Large</th></tr></thead><tbody>` +
    rows.map(([gear, a, b]) => `<tr><th>${gear}</th><td>${a}</td><td>${b}</td></tr>`).join("") + "</tbody></table>";
  return `<section class="card history"><h3>This connection</h3>
<p>Gear visits · Counts the first position and each reported change on a 2×12. Front position is provisional.</p>
${usage}<p>System battery · ${levels.map(n => n + "%").join(" ← ") || "Unknown"}</p>
<p>Packet warnings · ${warnings.map(w => w === "invalidLength" ? "Length" : "Value").join(" ← ") || "None"}</p>
<small>Newest first. Check stored faults and lifetime gear use in E-TUBE Maintenance.</small></section>`;
}

function bike(s) {
  const { battery, model, firmware, leftCell, rightCell, unverifiedFront: front } = s.link.snapshot;
  const parts = profile(s)?.components ?? [{ role: "rearDerailleur", model, firmware }];
  const problem = ["invalidLength", "invalidValue"].includes(s.link.snapshot.problem);
  return `<h2 tabindex="-1">${profile(s) ? esc(valueOf(s, "bikeName")) : bikeTitle(battery, s.demo)}</h2>
${problem ? '<p class="text" role="status">Invalid reading. Values shown may be out of date.</p>' : ""}
${profile(s) ? gearSummary(s) : ""}
${s.demo ? "" : frontPosition(front, s.link.snapshot.rear) + gearLabels(s.link.snapshot)}
<ul class="card list">${parts.map(part => component(part, s.demo)).join("")}${s.demo ? "" : cellRow("Left", leftCell) + cellRow("Right", rightCell)}</ul>
${!s.demo && (!leftCell || !rightCell) ? '<p class="fine">Missing a shifter level? Disconnect, refresh Status in E-TUBE Maintenance, then disconnect E-TUBE and reconnect here.</p>' : ""}
${!s.demo && s.stats ? diagnostics(s.stats) : ""}
<p class="fine">${s.demo ? "Example versions only." : "The reported version may be Bluetooth LE firmware."} ${firmwareNote}</p>
<div class="acts">${act("disconnect", s.demo ? "Leave the demo" : "Disconnect")}</div>
${s.demo ? "" : "<p class=\"fine\">Disconnect when you're done, and check that the bike shifts before you ride.</p>"}`;
}

const list = s => `<h2 tabindex="-1">${profile(s) ? "Demo settings" : "Settings unavailable"}</h2>
${profile(s) ? "" : "<p class=\"text\">Disconnect before using E-TUBE for real settings, pairing and maintenance. The start screen has the steps under “Change a setting on your bike”. You can try these controls on the demo bike.</p>"}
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

function select(s, key, entries = Object.entries(settings[key].choices)) {
  const selected = valueOf(s, key);
  const options = entries.map(([value, label]) =>
    `<option value="${value}"${selected === value ? " selected" : ""}>${label}</option>`).join("");
  return `<select id="${s.id ?? ""}${key}" data-key="${key}" aria-label="${settings[key].name}">${options}</select>`;
}

const dropdown = (s, key, entries) =>
  `<label class="card">${settings[key].name}${select(s, key, entries)}</label>`;

function modeName(s, slot) {
  return slot === "manual" ? "Manual" : `${slot} · ${show("type", valueOf(s, "type", slot))}`;
}

function profileControls(s, mode) {
  const file = valueOf(s, mode);
  const labels = Object.keys(settings[mode].choices).map(id => [id, esc(profileLabel(s, id))]);
  const options = labels.filter(([id]) => id !== file)
    .map(([id, label]) => `<option value="${id}">${label}</option>`).join("");
  const name = esc(s.changes[storageKey(s, "profileName")] ?? "");
  return `${dropdown(s, mode, labels)}
<div class="card manage"><label>Profile name<input id="${s.id ?? ""}profile-name" maxlength="24" value="${name}" placeholder="Profile ${file}"></label>
${act("profile", "Rename", "", 'data-value="rename"')}
<label>Copy settings to<select id="${s.id ?? ""}copy-to">${options}</select></label>
${act("profile", "Copy", "", 'data-value="copy"')}
${act("profile", "Reset this profile", "", 'data-value="reset"')}</div>`;
}

function modes(s) {
  const buttons = choices(s, "mode", slot => {
    const type = slot === "manual" ? slot : valueOf(s, "type", slot);
    return `<span>${modeName(s, slot)}<small>${modeText[type]}</small></span>`;
  }, "card");
  const mode = valueOf(s, "mode");
  const picker = `<div class="modes">${buttons}</div>`;
  if (mode === "manual") return picker;
  const pattern = valueOf(s, "type") === "semiSynchronized"
    ? dropdown(s, "frontUp") + dropdown(s, "frontDown")
    : dropdown(s, "up", shiftPoints(s, "up")) + dropdown(s, "down", shiftPoints(s, "down"));
  return `${picker}<p class="fine">Six demo profiles per drivetrain. S1 and S2 share edits if they use the same profile.</p>
${profileControls(s, mode)}${dropdown(s, "type")}${pattern}${dropdown(s, "interval")}${choice(s, "control")}
<p class="fine">Position control limits the small chainring to rear gears 1–10 in this preview.</p>
${previewControls(s)}`;
}

function previewControls(s) {
  const hold = valueOf(s, "multi") === "on"
    ? act("hold", "Hold −", "", 'data-key="rearDown"') + act("hold", "Hold +", "", 'data-key="rearUp"') : "";
  return `<div class="card preview"><b>Try the demo</b>${gearSummary(s)}
<div class="acts">${act("step", "Rear −", "", 'data-key="rearDown"')}${act("step", "Rear +", "", 'data-key="rearUp"')}${act("front", "Front")}${hold}</div>
<small>${hold ? "Tap Hold to preview a long press. " : ""}Timings are examples.</small></div>`;
}

function buttonSelect(s, side, label) {
  const key = side + label;
  return `<label><span class="key">${label}</span>${select(s, key)}</label>
${act("test", "Try " + label, "try", `data-key="${key}" aria-label="Try ${settings[key].name}"`)}`;
}

// Mirror the right shifter for the left hand.
const drawing = side => `<h3>${side === "left" ? "Left" : "Right"}</h3><svg viewBox="26 20 118 140" aria-hidden="true"><g${side === "left" ? " transform=\"matrix(-1 0 0 1 170 0)\"" : ""}>
<path class="tape" d="M0 61C28 57 43 68 52 87C66 112 64 122 48 133C36 141 20 145 0 149"/><path class="turns" d="M0 61C28 57 43 68 52 87C66 112 64 122 48 133C36 141 20 145 0 149"/>
<path class="lever" d="M112 76L125 72C126.5 88 125 98 121 112C117 128 114 138 116 150C117 156 113 157 110 153L106 147C110 140 112 128 114 116C117 102 116 90 112 76Z"/>
<path class="glint" d="M121 80C122 94 119 108 115 122"/>
<path class="smooth" d="M110.5 98L106.5 105L96 114C94.5 116 94.5 121 97 127L105.5 144.5C106.3 146 107.2 145.5 107.8 144L108.6 141C105 135 104.5 124 105.8 113Z"/>
<path class="ribbed" d="M113 95C116 96 117.5 99 117 103C116 116 113 130 110 139C109 141.5 107.5 141 106.8 138.5C105 130 105.5 117 108 106C109 101 110.5 97 113 95Z"/>
<path class="ribs" d="M109 109L115.5 104M108 115L115 109.5M107.5 121L114 115.5M107.3 127L113 121.5M107.5 133L111.7 128"/>
<path class="hood" d="M37 58L62 58C79 57 88 53 94 47C101 40 102 31 109 27.5C115 24 124 26 133 31C139 34.5 140 39 137.5 45L126 73C121 76 117 79 112 78L103 82.5C95 86 84 84 79 88C75 91 75.5 94 75 98C66 97 60 93 55 88C48 82 41 75 38.5 69C37 65 36 61 37 58Z"/>
<path class="front" d="M137.5 45L126 73C123 75 121 70 115 64.5C119 54 122 46 128 43.5C131 42.5 135 43 137.5 45Z"/>
<path class="crease" d="M62 62C80 62 91 56 98 48M101 79L113 64.5C119 66 122 70 124 74"/><circle class="pivot" cx="115" cy="71.5" r="3"/></g></svg>`;
const shifter = (s, side) => `<div class="card shifter">${drawing(side)}
${buttonSelect(s, side, "X")}${buttonSelect(s, side, "Y")}</div>`;

function pressShifters(s) {
  const waiting = unread(s);
  const card = side => {
    const label = waiting.includes(side) ? `Press ${side}` : paired(s, side) ? "Loaded" : "Unpaired";
    return `<div class="card shifter">${drawing(side)}
${act("press", label, waiting.includes(side) ? "try main" : "try", `data-key="${side}"${waiting.includes(side) ? "" : " disabled"}`)}</div>`;
  };
  return `<p class="text" role="status">${waiting.length === 2 ? "Press one paddle on each shifter, once." : `Now press one paddle on the ${waiting[0]} shifter.`}</p>
<div class="shifters">${card("left")}${card("right")}</div>
<p class="fine">A shifter reports both its buttons when you press either paddle. On your bike, wait until Cyclist asks. Here, tap the buttons above.</p>`;
}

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
<div>${step(-1)}<strong>${show(key, value)}</strong>${step(1)}</div>
<div class="ticks" aria-hidden="true">${ticks}</div></div>`;
}

function buttonResult(s) {
  const key = s.lastButton;
  if (!key) return "";
  const result = paired(s, key) ? show(key, valueOf(s, key)) : "Unpaired";
  return `<p role="status">${settings[key].name} · ${result}</p>`;
}

function shifterStatus(s, side) {
  const status = paired(s, side) ? "Paired · Battery OK" : "Unpaired";
  return `<li>${roles[side + "Shifter"]}<span>${status}</span></li>`;
}

function searchButtons(s) {
  const choices = Object.entries(settings.leftX.choices);
  const options = choices.map(([value, name]) =>
    `<option value="${value}"${s.search === value ? " selected" : ""}>${name}</option>`).join("");
  const results = s.search ? assigned(s, s.search).join(", ") || "Unassigned" : "";
  const repeated = new Set(buttonKeys.map(key => valueOf(s, key)));
  const warnings = [...repeated].filter(value => assigned(s, value).length > 1)
    .map(value => `<p>Shared function · ${show("leftX", value)} on ${assigned(s, value).join(" and ")}. Check availability in Cyclist.</p>`);
  return `<div class="card"><label>Find a button<select id="${s.id ?? ""}button-search"><option value="">Choose a function</option>${options}</select></label>
<p role="status">${results}</p>${warnings.join("")}</div>`;
}

const details = {
  buttons: s => unread(s).length ? pressShifters(s) : `<p class="text">X and Y follow Cyclist’s labels. Try a shift below. D-FLY and RD buttons show their assigned function.</p>
${searchButtons(s)}<div class="shifters">${shifter(s, "left")}${shifter(s, "right")}</div>
${buttonResult(s)}
${gearSummary(s)}`,
  drivetrain: s => `${choice(s, "rings")}${choice(s, "cassette")}
<p class="text">Example tooth counts. Changing the drivetrain selects its own shift profiles.</p>${previewControls(s)}`,
  modes,
  multi: s => `<p class="text">Set how the rear derailleur responds to a long press.</p>${choice(s, "multi")}
${valueOf(s, "multi") === "on" ? dropdown(s, "speed") + choice(s, "limit") : ""}${previewControls(s)}`,
  wireless: s => `<div class="card manage"><label>Bike name<input id="${s.id ?? ""}bike-name" maxlength="24" value="${esc(valueOf(s, "bikeName"))}"></label>
${act("name", "Rename")}</div>${dropdown(s, "wireless")}${choice(s, "leftPair")}${choice(s, "rightPair")}
<p class="text">Demo only. On the bike, use E-TUBE for pairing and naming. If the link drops, close other bike apps, wake the bike and reconnect manually. Check both shifters before riding.</p>`,
  maintenance: s => `<p class="text">Simulated checks only. Use E-TUBE for real diagnostics.</p>
<ul class="card list">${shifterStatus(s, "left")}${shifterStatus(s, "right")}<li>Error log<span>No demo errors</span></li></ul>
${act("open", "Check buttons", "", 'data-key="buttons"')}${act("open", "Fine adjustment", "", 'data-key="adjust"')}`,
  adjust: s => `<p class="text">Move the demo derailleur one step at a time.</p>${scale(s, "rear")}${scale(s, "front")}`,
};

const backup = s => `<h2 tabindex="-1">Backups</h2>
<p class="text">On the start screen, save a local backup of the settings Cyclist shows. Reopen it to try a change on a copy.</p>
<div class="card soon"><b>Bike restore unavailable</b><p>${s.demo ? "Demo settings are examples and can't be backed up." : "Disconnect first. Ritzel cannot yet read every saved setting on your bike."}</p></div>`;

const change = s => {
  if (!s.pending || !profile(s)) return "";
  const { key, from, to, hold, holding, done, title } = s.pending;
  const heading = title ?? settings[key].name;
  const display = value => esc(title ? value : show(key, value));
  const duplicates = buttonKeys.includes(key) ? assigned(s, to).filter(name => name !== heading) : [];
  const side = key?.startsWith("left") ? "left" : "right";
  if (holding && !done) {
    return `<div class="shade" data-act="cancel"></div><div class="change" role="dialog" aria-modal="true" aria-label="Hold one ${side} paddle"><h3 tabindex="-1">Hold one ${side} paddle</h3>
<p>Hold either paddle on the ${side} shifter for a second, then release. This sets ${heading} to ${display(to)}.</p>
<div class="acts">${act("write", `Hold ${side} paddle`, "main")}${act("cancel", "Cancel")}</div>
<p class="fine">Demo only. On your bike, wait until Cyclist asks.</p></div>`;
  }
  return `<div class="shade" data-act="cancel"></div><div class="change" role="dialog" aria-modal="true" aria-label="${heading}"><h3 tabindex="-1">${done ? "Demo setting changed" : heading}</h3>
<p class="swap"><span>${done ? "Before" : "Now"}<b>${display(from)}</b></span>${icon("arrow")}<span>${done ? "Now" : "Proposed"}<b class="new">${display(to)}</b></span></p>
<div class="acts">${done ? act("keep", "Keep it", "main") + act("undo", "Put it back") : act("write", "Change it", "main") + act("cancel", "Leave it")}</div>
${duplicates.length ? `<p>Also assigned to ${duplicates.join(" and ")}. Check availability in Cyclist.</p>` : ""}
${done && hold ? "<p class=\"fine\">On your bike, reconnect and press both shifters again to check the change.</p>" : ""}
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
