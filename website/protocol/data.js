// The content of protocol.html. Keep it in step with spec/protocol.md. Nothing here talks to a bike.
const hex = n => n.toString(16).toUpperCase().padStart(2, "0");
const known = (value, role, note) => ({ text: hex(value), role, note });
const unknown = note => ({ text: "··", role: "quiet", note });

// Each step says who speaks, what is sent and whether the bike still shifts: "on", "may" or "paused".
export const exchanges = {
  gears: {
    title: "Watch the gears", who: "Ritzel in the browser", status: "Works today", now: true, from: "Measured",
    steps: [
      { dir: "out", label: "Connect", shift: "on", text: "You pick the bike in the browser. No passkey is needed for this part." },
      { dir: "out", label: "Tell me about gears", code: "subscribe 2AC1", shift: "on", text: "Ritzel subscribes once and never has to ask again." },
      { dir: "in", label: "Front 1 of 2, rear 4 of 12", code: "00 ·· ·· 01 02 04 0C ··", shift: "on", text: "The bike reports its gears several times a second. Four bytes give the positions and counts." },
      { dir: "out", label: "How full is the battery?", code: "read 2A19", shift: "on", text: "The battery uses a standard Bluetooth reading, the same one headphones use." },
      { dir: "in", label: "50%", code: "32", shift: "on", text: "One byte from 0 to 100. Here 32 in hex is 50." },
    ],
  },
  paddle: {
    title: "Identify a paddle", who: "The Mac check", status: "Works as a local tool", from: "Measured",
    steps: [
      { dir: "in", label: "Here is a random number", code: "read 2AF4", shift: "may", text: "Anything beyond live readings needs a login. The bike starts with a fresh 16-byte challenge." },
      { dir: "out", label: "Proof that I know the passkey", code: "01 + 16 bytes", shift: "may", text: "The tool encrypts the challenge using your passkey and sends the result. The passkey itself stays on the Mac. A second proof follows." },
      { dir: "in", label: "Accepted", code: "10 01 01, then 10 02 01", shift: "may", text: "Both replies must be positive and in order. After a refusal the tool stops and never tries again." },
      { dir: "out", label: "Open a setup session", code: "FF 00, then the opener", shift: "paused", text: "The bike now takes commands and stops shifting. That is why this needs a bike on a stand." },
      { dir: "in", label: "X was pressed. It means Front up", code: "33 41 18 01 02 E3 E0 E0 01 FF", shift: "paused", text: "Tap a paddle and its lever reports what both paddles do. This is how Ritzel sees button functions." },
      { dir: "out", label: "Close the session", code: "00 06 00", shift: "on", text: "The tool sends the exit and disconnects. Shifting came back after each test. Check it before you ride." },
    ],
  },
  read: {
    title: "Read the settings", who: "The Mac check", status: "Measured twice", from: "Measured",
    steps: [
      { dir: "out", label: "Log in and open a session", code: "FF 00", shift: "paused", text: "The same login and setup session as for the paddles." },
      { dir: "out", label: "Start the read-out", code: "00 03 00", shift: "paused", text: "One short command. There are no addresses to walk through." },
      { dir: "in", label: "Manual mode", code: "00 0B 00 00 ··", shift: "paused", text: "The bike sends one message per setting. Each carries a name tag, here 0B 00, followed by the value." },
      { dir: "in", label: "No chainring pattern", code: "00 0A B0 FF FF ··", shift: "paused", text: "The second session returned FF FF for chainrings. We received no cassette tag." },
      { dir: "none", label: "Check for gaps", shift: "paused", text: "Seven readings agreed. Only the first session reported the rear adjustment range." },
      { dir: "out", label: "Close the session", code: "00 06 00", shift: "on", text: "Shifting returns after leaving setup. Always check it before riding." },
    ],
  },
  write: {
    title: "Change a button", who: "Shimano’s Cyclist app", status: "Recorded on the Pixel", from: "Measured",
    steps: [
      { dir: "none", label: "Save what is there", shift: "on", text: "Our rule comes before the protocol: keep a verified backup of everything this change could touch." },
      { dir: "out", label: "Log in and open a session", code: "FF 00", shift: "paused", text: "Cyclist then asks for a press on each lever to load its current functions." },
      { dir: "out", label: "Change left X", code: "00 13 41 20 01 01 11 21 FF 40 00", shift: "paused", text: "Cyclist sends all four fields together. Left Y stays on Front shift down." },
      { dir: "in", label: "Press Y", code: "33 41 18 01 E2 03 E0 E0 01 FF", shift: "paused", text: "On the press, X still reports Front shift up." },
      { dir: "in", label: "The settings come back", code: "33 41 22 01 03 11 21 FF 40 FF", shift: "paused", text: "The reply repeats the packed settings. A read would return the version here." },
      { dir: "in", label: "Release Y", code: "33 41 18 01 EF 23 E0 E0 01 FF", shift: "paused", text: "X now reports Front Shift Next. The same sequence occurred when we restored Front shift up." },
      { dir: "none", label: "Read again", shift: "on", text: "We disconnected and reconnected after the restore. All 23 visible fields matched the original backup." },
    ],
  },
};

export function gearPacket(front, rear) {
  const pattern = name => unknown(`Ritzel looks up the ${name} here. Our bike sent no number it knows.`);
  return Array.from({ length: 17 }, (_, i) => ({
    0: known(0, "c", "Type 0, a gear report. Ritzel rejects other types."),
    1: unknown("The shift mode. 0 is manual, 5 is S1 and 6 is S2."),
    3: known(front, "a", `Front position ${front}. 1 is the small chainring.`),
    4: known(2, "a", "The bike has 2 chainrings."),
    5: known(rear, "b", `Rear gear ${rear}. 1 is the largest sprocket.`),
    6: known(12, "b", "The bike has 12 rear gears."),
    13: pattern("chainrings"), 14: pattern("chainrings"),
    15: pattern("cassette"), 16: pattern("cassette"),
  })[i] ?? unknown("Ritzel does not interpret this byte."));
}

export const batteryPacket = percent => [
  known(percent, "a", `${hex(percent)} in hex is ${percent}. The whole message is one number.`),
];

export const functions = {
  2: "Front shift up", 3: "Front shift down", 4: "Rear shift up", 5: "Rear shift down",
  9: "RD function", 15: "Front Shift Next", 20: "D-FLY Ch. 1", 21: "D-FLY Ch. 2", 22: "D-FLY Ch. 3", 23: "D-FLY Ch. 4",
};
export const presses = { 0: "pressed", 2: "held", 1: "released", 7: "idle" };

// The left lever on the tested connection, with Y idle.
export function paddlePacket(x, press) {
  const sample = (code, state, role, name) => known(state << 5 | code, role,
    `${name}: ${functions[code]}, ${presses[state]}. Upper 3 bits ${state.toString(2).padStart(3, "0")}, lower 5 bits ${code.toString(2).padStart(5, "0")}.`);
  return [
    known(0x33, "c", "A reply in the setup session."),
    known(0x41, "c", "Group 41: wireless switches."),
    known(0x18, "c", "Message 18: a paddle report."),
    known(1, "quiet", "Pairing position of this lever. It can differ after pairing again."),
    sample(x, press, "a", "X"),
    sample(3, 7, "b", "Y"),
    known(0xe0, "quiet", "The unused third field reported idle with code 0."),
    known(0xe0, "quiet", "The unused fourth field reported idle with code 0."),
    known(1, "quiet", "Cyclist reads the low bit for battery status. Its meaning is unverified."),
    known(0xff, "quiet", "The last byte was FF throughout this trial."),
  ];
}

// Cyclist's settings use other numbers for the functions than the live reports do.
const stored = { "Front shift up": 0, "Front Shift Next": 18 };
export function changeRequest(x) {
  const code = stored[x];
  return [
    known(0x00, "quiet", "The first byte of the request prefix. It gives no slot number."),
    known(0x13, "quiet", "Cyclist uses 00 13 when the destination matches the application slot."),
    known(0x41, "c", "Wireless switches."),
    known(0x20, "c", "Used for both reading and changing functions."),
    known(1, "quiet", "Left lever pairing position in this session. It can change."),
    known(0x01, "quiet", "Same in both directions. Meaning unverified."),
    known(0x11, "quiet", "Both writes used 11 here. Reads used 03."),
    known((code & 15) << 4 | 1, "a", `Left X and left Y share this byte. X is ${x}. Y is Front shift down.`),
    known(0xff, "b", "Two more buttons this lever doesn’t have. Cyclist fills them in as well."),
    known(code >> 4 << 6, "a", "The rest of all four function numbers, two bits each."),
    known(0x00, "quiet", "Both writes ended in 00. Meaning unverified."),
  ];
}

export const kinds = {
  stream: "In the read-out",
  ask: "Ask for it",
  press: "Press to see it",
  mystery: "Not decoded",
};
const entry = (tag, name, kind, from, text) => ({ tag, name, kind, from, text });
export const drawers = [
  entry("0B 00", "Shift mode", "stream", "Measured", "0 is manual, 5 is S1 and 6 is S2. Freehub tried to write this once and the bike answered no."),
  entry("0A B0", "Chainrings", "stream", "Source", "A pattern number for the selected pair, such as 50/34. Our bike sent no value."),
  entry("0B B0", "Cassette", "stream", "Source", "A pattern number for the selected cassette, such as 11–34. Our bike did not send it."),
  entry("0A 08", "Front position", "stream", "Measured", "1 is the small chainring and 2 the large one."),
  entry("0B 08", "Rear position", "stream", "Measured", "1 is the largest sprocket."),
  entry("0A 18", "Front gear range", "stream", "Measured", "The lowest and highest front position. Our bike sent 1 and 2."),
  entry("0B 18", "Rear gear range", "stream", "Measured", "The lowest and highest rear position. Our bike sent 1 and 12."),
  entry("0B 20", "Rear adjustment range", "stream", "Measured", "The limits for fine adjustment. One of two sessions gave −18 to +18. The current offset is not included."),
  entry("26 10", "Battery tag", "stream", "Measured", "Both sessions gave 80 in decimal. The standard Bluetooth battery level was 50%."),
  entry("26 40", "Battery tag", "stream", "Measured", "Both sessions gave 50 in decimal. One match with the standard level does not establish its meaning."),
  entry("01 2C", "Firmware", "ask", "Source", "The reply comes back as 01 2E. Our bike sent 01 2E 44 00 during setup, which fits firmware 4.4.0."),
  entry("32 AC", "Synchro map", "ask", "Source", "Cyclist selects a mode, direction and front position. The primary row carries two rear positions or FE and a compensation count."),
  entry("32 EC", "Secondary map", "ask", "Source", "This uses a separate map with the same row layout. Its role on this bike is unverified."),
  entry("0A B4", "Chainring pattern", "ask", "Source", "Cyclist asks the front derailleur. Pattern 6 means 50/34."),
  entry("0B B4", "Cassette pattern", "ask", "Source", "Cyclist asks the rear derailleur. For 12 speeds, pattern 18 means 11–34."),
  entry("0B 7C", "Gear-position rules", "ask", "Source", "Each chainring has a row with a rear limit and a substitute value. The setup stream remains unverified."),
  entry("0A 9C", "Front shift interval", "ask", "Source", "Cyclist reads one byte. Zero means Normal, one Slow and two Very slow."),
  entry("33 04", "Gear usage", "ask", "Source", "Cyclist reads history in sequences. An empty reply cannot establish usage."),
  entry("32 CC", "Error log", "ask", "Source", "Cyclist requests a failure history entry. An empty reply cannot rule out faults."),
  entry("41 18", "Button functions", "press", "Measured", "A lever reports its functions when you tap it. We found no way to ask without a press."),
  entry("0A 14", "Front adjustment", "ask", "Source", "Cyclist reads the current and maximum adjustment. Setup readings are provisional."),
  entry("0B 14", "Rear adjustment", "ask", "Source", "Cyclist reads the current and maximum adjustment. Setup readings are provisional."),
  entry("0B 54", "Multi-shift speed", "ask", "Source", "Cyclist reads the interval separately from the limits."),
  entry("0B 64", "Multi-shift limits", "ask", "Source", "Up and down have separate values."),
  entry("0B 6C", "Multi-shift switches", "ask", "Source", "The meaning of the bits depends on the switches."),
  entry("40 54", "Wireless mode", "ask", "Source", "Cyclist uses one byte for Off, ANT, Bluetooth LE or both."),
  ...["0B 0C", "0B 44", "0A 10", "01 B0", "02 00", "40 48"].map(tag =>
    entry(tag, "Unknown", "mystery", "Source", "It arrives in the read-out, but nobody has worked out what it means. Ritzel skips this tag.")),
];
