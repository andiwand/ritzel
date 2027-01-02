// User-supplied maintenance readings stay separate from bike settings and browser warnings.
export const maintenanceFormat = "ritzel-maintenance-v1";
const dateOK = day => typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
const percent = n => Number.isInteger(n) && n >= 0 && n <= 100;

export function validateMaintenance(record) {
  const { date, usage, faults, format } = record;
  if (format !== maintenanceFormat || Object.keys(record).length !== 4 || !dateOK(date) ||
      !Array.isArray(faults) || faults.length > 100) throw new Error();
  if (usage !== null) {
    const { top, low, rear } = usage;
    if (Object.keys(usage).length !== 3 || !percent(top) || !percent(low) || top + low !== 100 ||
        !Array.isArray(rear) || rear.length !== 12 || !rear.every(percent) ||
        Math.abs(100 - rear.reduce((a, b) => a + b)) > 6) throw new Error();
  }
  for (const fault of faults) {
    if (Object.keys(fault).length !== 2 || !dateOK(fault.date) || typeof fault.code !== "string" ||
        !/^[EW][0-9A-F]{3,6}$/.test(fault.code)) throw new Error();
  }
  return record;
}

export function maintenanceView(record) {
  const { usage, faults, date } = validateMaintenance(record);
  const rows = usage?.rear.map((value, i) =>
    `<tr><th scope="row">Gear ${i + 1}</th><td><meter min="0" max="100" value="${value}"></meter></td><td>${value}%</td></tr>`);
  const history = [...faults].sort((a, b) => b.date.localeCompare(a.date))
    .map(entry => `<li>${entry.date} · ${entry.code}</li>`).join("");
  return (usage ? `<h3>Gear use · ${date}</h3><p>TOP ${usage.top}% · LOW ${usage.low}%. Check the percentages against the screenshot.</p>
<table aria-label="Rear gear use"><tbody>${rows.reverse().join("")}</tbody></table>` : "") +
    `<h3>Faults entered from Cyclist</h3>${history ? `<ul>${history}</ul>` : "<p>No codes entered.</p>"}`;
}

export function maintenanceEditor(panel, download) {
  const picker = panel.querySelector("[type=file]");
  const date = panel.querySelector("[type=date]");
  const code = panel.querySelector("[type=text]");
  const output = panel.querySelector("[data-history]");
  const status = panel.querySelector("[role=status]");
  const save = panel.querySelector("[data-export]");
  const add = panel.querySelector("[data-add]");
  date.value = new Date().toISOString().slice(0, 10);
  const empty = () => ({ format: maintenanceFormat, usage: null, date: date.value, faults: [] });
  let record = empty();
  picker.onchange = async () => {
    const files = picker.files;
    add.disabled = save.disabled = true;
    output.replaceChildren();
    status.textContent = "";
    try {
      const file = files[0];
      if (file?.size > 16384) throw new Error();
      const next = file ? validateMaintenance(JSON.parse(await file.text())) : empty();
      if (files !== picker.files) return;
      record = next;
      output.innerHTML = maintenanceView(record);
      add.disabled = false;
      save.disabled = !record.usage && !record.faults.length;
    } catch {
      if (files === picker.files) status.textContent = "Choose a Ritzel maintenance file or clear the selection.";
    }
  };
  add.onclick = () => {
    const fault = { date: date.value, code: code.value.trim().toUpperCase() };
    try {
      const next = validateMaintenance({ ...record, faults: [...record.faults, fault] });
      output.innerHTML = maintenanceView(next);
      record = next;
      save.disabled = false;
      code.value = "";
      status.textContent = "Download the updated file to keep this entry.";
    } catch {
      status.textContent = "Use a date and an E or W code with 3–6 hex digits. Each file holds up to 100 entries.";
    }
  };
  save.onclick = () => download(record, `ritzel-maintenance-${record.date}.json`);
}
