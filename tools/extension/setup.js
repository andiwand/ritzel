import { parseFile } from "./app/backup.js";
import { download, openFiles } from "./app/records.js";
import { updateEditor } from "./app/updates.js";
import { observationTable, updatePanel } from "./app/views.js";

const get = id => document.getElementById(id);
const marker = "ritzel.pending";
const writes = ["change", "restore"];
let busy = false;

function controls() {
  const pending = localStorage.getItem(marker);
  get("recovery").hidden = busy || !pending;
  get("previous").textContent = pending === "change" ? "Previous Left X · Front shift up." :
    pending === "restore" ? "Previous Left X · Front Shift Next." : "";
  get("original").disabled = busy || !!pending;
  for (const button of document.querySelectorAll("[data-action]")) {
    button.disabled = busy || !!pending || (writes.includes(button.dataset.action) && !get("original").files.length);
  }
}

function say(text) {
  const line = document.createElement("li");
  line.textContent = text;
  document.querySelector("ol").append(line);
  line.scrollIntoView({ block: "nearest" });
}

function connect(request) {
  return new Promise((resolve, reject) => {
    const port = chrome.runtime.connectNative("at.stefl.ritzel");
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      reject();
    });
    port.onMessage.addListener(message => {
      if (message.prompt) return say(message.prompt);
      resolve(message);
      port.disconnect();
    });
    port.postMessage(request);
  });
}

async function start(action) {
  if (busy || localStorage.getItem(marker)) return;
  busy = true;
  controls();
  get("progress").hidden = false;
  document.querySelector("ol").replaceChildren();
  get("reading").replaceChildren();
  const request = { action };
  try {
    if (writes.includes(action)) {
      const file = get("original").files[0];
      if (!file || file.size > 16384) throw new Error();
      request.backup = parseFile(await file.text());
      if (!request.backup.observations?.every(r => r.capturedAt)) throw new Error();
    }
    // Another tab may have started while the backup was being read.
    if (localStorage.getItem(marker)) {
      say("Another setup session needs attention. No request sent.");
      return;
    }
    localStorage.setItem(marker, action);
    say("Looking for one bike. Check the name in the Mac dialog.");
    const result = await connect(request);
    if (result.error) throw new Error();
    if (result.cancelled) {
      say("Cancelled before login.");
    } else if (writes.includes(action)) {
      if (result.before.length !== 4 || result.readback.length !== 4) throw new Error();
      for (const [i, key] of ["Left X", "Left Y", "Right X", "Right Y"].entries()) {
        say(`${key} · Before ${result.before[i]} · Readback ${result.readback[i]}`);
      }
      say(result.matched ? "Readback matched. Check persistence in Cyclist." : "Readback differs. Check both levers in Cyclist.");
    } else if (result.record) {
      get("reading").innerHTML = observationTable([parseFile(JSON.stringify(result.record))]);
    } else if (!result.login) throw new Error();
    if (!result.cancelled) say("Disconnected. Check normal shifting before riding.");
    if (result.cancelled || !writes.includes(action)) localStorage.removeItem(marker);
  } catch {
    say(localStorage.getItem(marker) ?
      "No confirmed result. No retry. Check the host installation, backup and connection." :
      "Choose the original timestamped backup. No connection made.");
  } finally {
    busy = false;
    controls();
  }
}

document.addEventListener("click", event => {
  if (event.target.dataset.action) start(event.target.dataset.action);
});
get("clear").onclick = () => {
  localStorage.removeItem(marker);
  controls();
};
get("original").onchange = controls;
document.querySelector("main").insertAdjacentHTML("beforeend", updatePanel);
updateEditor(document.querySelector(".updates"), download);
document.addEventListener("change", openFiles);
addEventListener("storage", controls);
addEventListener("beforeunload", event => {
  if (busy) event.preventDefault();
});
controls();
