// Offline only. Treat imported metadata as untrusted even when it came from the APK tool.
import { compareVersions, releases, version } from "./firmware.js";

const apkLimit = 256 * 1024 * 1024;
const headers = {
  "RDR7150-D": [45, 4, 4, 1],
  "3RDR7150-D": [45, 4, 4, 3],
  FDR7150: [45, 3, 4, 1],
  STR7170: [45, 1, 4, 1],
  BTDN300: [37, 0, 4, 1],
};
export const families = {
  "RD-R7150": ["RDR7150-D", "3RDR7150-D"],
  "FD-R7150": ["FDR7150"],
  "BT-DN300": ["BTDN300"],
  "ST-R7170-L": ["STR7170"],
  "ST-R7170-R": ["STR7170"],
};
const current = "ritzel-firmware-inventory-v2";

export function inventory(record) {
  const { files, cyclist, format } = record;
  if (format !== current && format !== "ritzel-firmware-inventory-v1") throw new Error();
  if (Object.keys(record).length !== 3 || typeof cyclist !== "string" || !version.test(cyclist) ||
      !Array.isArray(files) || !files.length || files.length > 32) throw new Error();
  const names = new Set();
  for (const file of files) {
    const name = file.family + "." + file.version;
    if (Object.keys(file).length !== (format === current ? 12 : 4) ||
        typeof file.family !== "string" || !Object.hasOwn(headers, file.family) ||
        typeof file.version !== "string" || !version.test(file.version) || names.has(name) ||
        !Number.isInteger(file.size) || file.size < 1 || file.size > 2097152 ||
        typeof file.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(file.sha256)) throw new Error();
    if (format === current) {
      const { series, unit, dcas, generation, offset, compressed, method, size, required } = file;
      if (typeof required !== "string" || !version.test(required) || compareVersions(required, cyclist) > 0 ||
          headers[file.family].some((v, i) => v !== [series, unit, dcas, generation][i]) ||
          !Number.isInteger(offset) || offset < 30 || size < 50 || !Number.isInteger(compressed) ||
          compressed < 1 || compressed > 3 * 1024 * 1024 || offset + compressed > apkLimit ||
          ![0, 8].includes(method) || (method === 0 && compressed !== size)) throw new Error();
    }
    names.add(name);
  }
  return record;
}

// SHA-256 of the five assets in the reference installation. No firmware is bundled.
const reference = new Map([
  ["3RDR7150-D.4.3.1.dat", "652c8e419fafa5babb0e6fb0599e89a69144acedebdd209836ce583d5870ee5d"],
  ["BTDN300.4.2.0.dat", "a31a765d64876716aaf2ca94a1e023324725549fd2a89fdfd393008c41c5de65"],
  ["FDR7150.4.2.0.dat", "6f604c0f31783da637faf61b15c3890470d74dc8f966b914cd7c9220ee5b111c"],
  ["RDR7150-D.4.3.1.dat", "f16077176ec4806fc993b7216ee2a5046c8b5367c8c7e117b88ee390ef14fd8c"],
  ["STR7170.4.3.0.dat", "663a8323af99029da144b83e15fb146552b8ac35b1f74d372c6c4939cf3675ec"],
]);

function header(bytes, family, expected) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const embedded = `${bytes[16] >> 4}.${bytes[16] & 15}.${bytes[17]}`;
  if (bytes.length < 50 || view.getUint32(24, true) !== bytes.length ||
      embedded !== expected || bytes[18] !== 0 || !bytes[44] ||
      headers[family].some((v, i) => bytes[40 + i] !== v)) throw new Error();
  return bytes.subarray(44, 47).join(".");
}

async function digest(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
}

function referenceMatch(file) {
  const known = reference.get(`${file.family}.${file.version}.dat`);
  if (known && known !== file.sha256) throw new Error();
  return Boolean(known);
}

async function verify(bytes, file) {
  if (bytes.length !== file.size || header(bytes, file.family, file.version) !== file.required ||
      await digest(bytes) !== file.sha256) throw new Error();
}

function imageName(name) {
  const match = /^([A-Z0-9-]+)\.(\d+\.\d+\.\d+)\.dat$/.exec(name);
  if (!match || !Object.hasOwn(headers, match[1]) || !version.test(match[2])) return null;
  return { family: match[1], version: match[2] };
}

export async function inspectImage(input) {
  const name = imageName(input.name);
  if (!name || input.size < 50 || input.size > 2097152) throw new Error();
  const bytes = new Uint8Array(await input.arrayBuffer());
  if (bytes.length !== input.size) throw new Error();
  const required = header(bytes, name.family, name.version);
  const sha256 = await digest(bytes);
  const file = { ...name, size: bytes.length, generation: bytes[43], required, sha256 };
  return { file, bytes, source: referenceMatch(file) ? "Matches the reference APK" : "Header only. Origin unverified" };
}

export async function folderImages(directory) {
  const files = [];
  // Ignore unrelated files and subfolders without requesting their contents.
  for await (const entry of directory.values()) {
    if (entry.kind !== "file" || !imageName(entry.name)) continue;
    if (files.length >= 32) throw new Error();
    files.push(await entry.getFile());
  }
  return files;
}

export function imageEditor(panel) {
  const picker = panel.querySelector("[data-images]");
  const folder = panel.querySelector("[data-folder]");
  const output = panel.querySelector("[data-images-result]");
  let request = 0;
  async function check(getFiles) {
    const id = ++request;
    output.textContent = "Reading local files…";
    try {
      const files = await getFiles();
      if (!files.length || files.length > 32) throw new Error();
      const results = [];
      for (const input of files) {
        if (id !== request) return;
        const line = document.createElement("p");
        try {
          const { file, source } = await inspectImage(input);
          const model = Object.keys(families).find(m => families[m].includes(file.family));
          const order = compareVersions(file.version, releases.get(model));
          const status = order === 0 ? "Matches list" : order < 0 ? "Older than list" : "Ahead of list";
          line.textContent = `${input.name} · ${status} · MCU generation ${file.generation} · ${source} · SHA-256 ${file.sha256}`;
        } catch {
          line.textContent = "Rejected a file. Check its original name, size, header and contents.";
        }
        results.push(line);
      }
      if (id === request) output.replaceChildren(...results);
    } catch (error) {
      if (id === request) output.textContent = error.name === "AbortError" ? "No folder selected." :
        "Choose up to 32 supported .dat files or their immediate folder.";
    }
  }
  picker.onchange = () => check(() => [...picker.files]);
  folder.hidden = !window.showDirectoryPicker;
  folder.onclick = () => {
    picker.value = "";
    check(async () => folderImages(await window.showDirectoryPicker({ mode: "read" })));
  };
}

// Only read the member located by the inventory. Cap output before accepting any chunk.
export async function stageImage(model, expected, record, apk) {
  const report = inventory(record);
  const files = report.files.filter(f => families[model].includes(f.family) && f.version === expected);
  if (report.format !== current || files.length !== 1 || apk.size > apkLimit) throw new Error();
  const [file] = files;
  const end = file.offset + file.compressed;
  if (end > apk.size) throw new Error();
  let stream = apk.slice(file.offset, end).stream();
  if (file.method === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
  const bytes = new Uint8Array(file.size);
  let length = 0;
  await stream.pipeTo(new WritableStream({
    write(chunk) {
      if (length + chunk.length > bytes.length) throw new Error();
      bytes.set(chunk, length);
      length += chunk.length;
    },
  }));
  if (length !== bytes.length) throw new Error();
  await verify(bytes, file);
  return { file, bytes, source: referenceMatch(file) ? "Matches the reference APK" : "Matches the supplied inventory" };
}

// Simulate a partial copy, a complete copy and recovery. No assumptions about device storage.
export async function rehearseImages({ model, original, target }, before, after) {
  if (releases.get(model) !== target || compareVersions(original, target) >= 0 ||
      before.file.version !== original || after.file.version !== target ||
      !families[model].includes(before.file.family) || before.file.family !== after.file.family) throw new Error();
  const memory = new Uint8Array(Math.max(before.bytes.length, after.bytes.length));
  async function restore() {
    memory.fill(0xff);
    memory.set(before.bytes);
    await verify(memory.slice(0, before.file.size), before.file);
  }
  await restore();
  for (const limit of [Math.floor(after.file.size / 2), after.file.size]) {
    try {
      memory.fill(0xff);
      memory.set(after.bytes.subarray(0, limit));
      if (limit === after.file.size) await verify(memory.slice(0, limit), after.file);
    } finally {
      await restore();
    }
  }
}

export async function stageSelection(files, model, expected) {
  if (files.length === 1) {
    const image = await inspectImage(files[0]);
    if (image.file.version !== expected || !families[model].includes(image.file.family)) throw new Error();
    return image;
  }
  const json = files.find(f => /\.json$/i.test(f.name));
  const apk = files.find(f => /\.apk$/i.test(f.name));
  if (files.length !== 2 || !json || !apk || json.size > 32768) throw new Error();
  return stageImage(model, expected, JSON.parse(await json.text()), apk);
}

export function rehearsalEditor(output, review) {
  const section = document.createElement("details");
  section.innerHTML = `<summary>Rehearse with local firmware files</summary>
<p>For each version choose a .dat file, or a Cyclist base APK together with its Ritzel inventory.
Use inventories you generated yourself. This checks file contents in memory only.
It cannot verify device compatibility or recovery on the bike.</p>
<input type="file" multiple accept=".dat,.apk,.json" aria-label="Original APK and inventory or .dat">
<p role="status"></p>
<input type="file" multiple accept=".dat,.apk,.json" aria-label="Target APK and inventory or .dat" hidden>
<p role="status"></p>`;
  output.append(section);
  const [first, second] = section.querySelectorAll("input");
  const original = first.nextElementSibling;
  const result = second.nextElementSibling;
  let before;
  first.onchange = async () => {
    before = null;
    second.hidden = true;
    second.value = "";
    result.textContent = "";
    const files = first.files;
    original.textContent = "Checking the original version…";
    try {
      const image = await stageSelection([...files], review.model, review.original);
      if (files !== first.files) return;
      before = image;
      original.textContent = `${image.file.size} bytes · ${review.original} · ${image.source}. Choose ${review.target}.`;
      second.hidden = false;
    } catch {
      if (files === first.files) original.textContent = "Choose the installed version as a .dat file or an APK with a matching v2 inventory.";
    }
  };
  second.onchange = async () => {
    const saved = before;
    const files = second.files;
    result.textContent = "Checking the target and rehearsing in memory…";
    try {
      const after = await stageSelection([...files], review.model, review.target);
      await rehearseImages(review, saved, after);
      if (before === saved && files === second.files) {
        result.textContent = `Simulation only. Target · ${after.source}. Restored the original copy after partial and full transfers in memory.`;
      }
    } catch {
      if (before === saved && files === second.files) result.textContent = "Could not verify a unique matching target and restore the original copy.";
    }
  };
}
