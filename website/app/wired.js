import { compareVersions, releases } from "./firmware.js";

// The chooser can report a USB identifier without opening or claiming the adapter.
const vendorId = 0x1e44;
const productId = 0x7151;

function usbDetails(device) {
  const hasPair = device.configurations?.some(config => config.interfaces.some(iface =>
    iface.alternates.some(alt => ["in", "out"].every(direction =>
      alt.endpoints.some(endpoint => endpoint.type === "bulk" && endpoint.direction === direction)))));
  return hasPair ? "USB bulk input and output are listed." : "No paired bulk endpoints visible.";
}

export async function checkAdapter(api, route) {
  let device;
  let message;
  try {
    if (route === "serial") {
      device = await api.serial.requestPort({ filters: [{ usbVendorId: vendorId, usbProductId: productId }] });
    } else if (route === "usb") {
      device = await api.usb.requestDevice({ filters: [{ vendorId, productId }] });
    } else throw new Error();
    const info = route === "serial" ? device.getInfo() : device;
    const matches = route === "serial"
      ? info.usbVendorId === vendorId && info.usbProductId === productId
      : info.vendorId === vendorId && info.productId === productId;
    if (matches) {
      const details = route === "serial" ? "The OS exposes a serial port." : usbDetails(device);
      message = `The USB identifiers match an SM-PCE02. ${details} Bike communication remains untested.`;
    } else message = "Could not confirm an SM-PCE02.";
  } catch (error) {
    if (!device && error.name === "NotFoundError") return "No adapter selected.";
    message = "Adapter check unavailable. Check your browser permissions and driver.";
  }
  if (device) {
    try {
      await device.forget();
    } catch {
      message += " Clear the adapter permission in browser settings.";
    }
  }
  return message;
}

export function wiredEditor(panel, api = navigator) {
  const buttons = [...panel.querySelectorAll("[data-wired]")];
  const status = panel.querySelector("[data-adapter]");
  for (const button of buttons) {
    const route = button.dataset.wired;
    button.hidden = !(route === "serial" ? api.serial?.requestPort : api.usb?.requestDevice);
    button.onclick = async () => {
      for (const item of buttons) item.disabled = true;
      status.textContent = "Choose your SM-PCE02.";
      status.textContent = await checkAdapter(api, route);
      for (const item of buttons) item.disabled = false;
    };
  }
  if (buttons.every(button => button.hidden)) {
    status.textContent = "No adapter chooser available. Try desktop Chrome on HTTPS or localhost.";
  }
}

// Physical wiring is independent of which browser API can see the PC adapter.
export function updateRoutes(model) {
  if (!releases.has(model)) throw new Error();
  const routes = new Map([
    ["USB · bike network", "Use E-TUBE PROJECT Professional on Windows. Connect the SM-PCE02 to the bike’s E-TUBE network with the target wired into it."],
  ]);
  if (model.startsWith("ST-")) {
    routes.set("USB · single lever", "Use E-TUBE PROJECT Professional on Windows. Connect the SM-PCE02 directly to this lever with the SD300 PC link cable. Select single unit connection.");
    routes.set("Cyclist · battery", "Wire this lever to the battery with an EW-SD300-I. Connect Cyclist to the rear derailleur over Bluetooth.");
    routes.set("Cyclist · junction", "Use an EW-JC304 and two EW-SD300-I wires to include the lever and rear derailleur. Connect Cyclist over Bluetooth.");
  }
  return routes;
}

export function compareOffer(review, model, installed, offered) {
  if (review.model !== model || installed.trim() !== review.original || offered.trim() !== review.target ||
      releases.get(model) !== review.target || compareVersions(review.original, review.target) >= 0) {
    return "Stop. Recheck the component, installed version and offered version in E-TUBE.";
  }
  return "The values you entered match the saved check. E-TUBE determines compatibility and performs the update. Keep power and cables connected until it finishes. If interrupted, follow E-TUBE recovery.";
}

export function compareReadback(review, model, version) {
  if (model !== review.model) return "Wrong component. Check the original unit again.";
  if (version.trim() !== review.target) return "Version mismatch. Stop changes and check recovery in E-TUBE.";
  return "Reported target matches. Other settings and pairing still need verification.";
}

export function handoffEditor(output, review) {
  const routes = updateRoutes(review.model);
  const section = document.createElement("section");
  section.innerHTML = `<p>Choose the connection used by Shimano’s updater. Keep the bike stationary.
Follow Shimano’s wiring instructions and use the TL-EW300 for SD300 wires.</p>
<select aria-label="Update connection"></select><p data-path></p>
<details><summary>Compare the offer in E-TUBE</summary>
<p>Check one unit only. Enter what the updater shows before starting.</p>
<select aria-label="Component in E-TUBE"><option value="">Select component</option></select>
<input aria-label="Installed version in E-TUBE" placeholder="Installed x.y.z" maxlength="11" autocomplete="off">
<input aria-label="Offered version in E-TUBE" placeholder="Offered x.y.z" maxlength="11" autocomplete="off">
<p role="status"></p></details>
<details><summary>Check the version after reconnecting</summary>
<p>Read the component again in E-TUBE. This manual check covers one version only.</p>
<select aria-label="Component after reconnecting"><option value="">Select component</option></select>
<input aria-label="Version after reconnecting" placeholder="Read back x.y.z" maxlength="11" autocomplete="off">
<p role="status"></p></details>`;
  if (review.target === "4.4.0" && (review.model.startsWith("ST-") || review.model === "RD-R7150")) {
    const warning = document.createElement("p");
    warning.textContent = "4.4.0 changes pairing restrictions. Check lever and derailleur compatibility in E-TUBE first. Your backup excludes pairing data.";
    section.prepend(warning);
  }
  output.append(section);
  const [route, unit, returned] = section.querySelectorAll("select");
  const [installed, offered, actual] = section.querySelectorAll("input");
  const [result, readback] = section.querySelectorAll('[role="status"]');
  for (const name of routes.keys()) route.add(new Option(name));
  for (const name of releases.keys()) {
    unit.add(new Option(name));
    returned.add(new Option(name));
  }
  route.onchange = () => {
    section.querySelector("[data-path]").textContent = routes.get(route.value);
    unit.value = installed.value = offered.value = result.textContent = "";
    returned.value = actual.value = readback.textContent = "";
  };
  route.onchange();
  section.oninput = () => {
    result.textContent = unit.value && installed.value && offered.value
      ? compareOffer(review, unit.value, installed.value, offered.value) : "";
    readback.textContent = returned.value && actual.value
      ? compareReadback(review, returned.value, actual.value) : "";
  };
}
