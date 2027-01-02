import initialize from "./di2.mjs";
import { bluetooth, simulator } from "./link.js";
export { bluetoothSupport } from "./link.js";

const phases = ["idle", "connecting", "connected", "wrongDevice", "connectionFailed"];
const problems = ["none", "outOfOrder", "invalidLength", "invalidValue"];
const cells = [null, "low", "medium", "high"];
const scenarios = ["ride", "lowBattery", "missing", "disconnected", "failure", "wrongDevice", "badPacket"];
const readings = ["battery", "gears", "model", "firmware"];
const empty = new Uint8Array();

function immutable(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}

function code(keys, key, first) {
  const index = keys.indexOf(key);
  if (index < 0) throw new RangeError("Unknown Di2 event");
  return index + first;
}

function validEvents(events) {
  if (!Array.isArray(events)) throw new TypeError("Expected an array of events");
  if (events.length > 4) return false;
  for (const event of events) {
    if (!(event instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
  }
  return true;
}

// Initialize once per page or worker. Each session has independent state.
export async function createDi2(options = {}) {
  const wasm = await initialize(options.wasmURL ? { locateFile: () => String(options.wasmURL) } : {});
  const api = {
    bluetooth: () => bluetooth(api, wasm.advertisement()),
    simulator: scenario => simulator(api, scenario),
    parseSetting(frame) {
      if (!(frame instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
      return wasm.parseSetting(frame);
    },
    parseUnitReply(reply) {
      if (!(reply instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
      return wasm.parseUnitReply(reply);
    },
    parseUnitWrite(command) {
      if (!(command instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
      return wasm.parseUnitWrite(command);
    },
    parseFrontExchange(request, parameters) {
      if (!(request instanceof Uint8Array && parameters instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
      return wasm.parseFrontExchange(request, parameters);
    },
    parseRearResponse(request, response) {
      if (!(request instanceof Uint8Array && response instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
      return wasm.parseRearResponse(request, response);
    },
    readLever(slot, events) {
      if (!Number.isInteger(slot) || slot < 0 || slot > 3) throw new RangeError("Invalid pairing position");
      return validEvents(events) ? wasm.readLever(slot, events) : null;
    },
    checkSwitch({ slot, liveX, liveY }, { liveX: x, liveY: y, slot: nextSlot }, events) {
      if (![slot, nextSlot, liveX, liveY, x, y].every(v => Number.isInteger(v) && v >= 0 && v <= 255)) {
        throw new RangeError("Invalid switch trial");
      }
      if (slot !== nextSlot || !validEvents(events)) return "conflict";
      return wasm.checkSwitch(slot, liveX, liveY, x, y, events);
    },
    checkLeftX({ slot, liveX, liveY, target }, events) {
      if (![slot, liveX, liveY].every(v => Number.isInteger(v) && v >= 0 && v <= 255) ||
          !["Front next", "Front up"].includes(target)) throw new RangeError("Invalid left X trial");
      if (!validEvents(events)) return "conflict";
      return wasm.checkLeftX(slot, liveX, liveY, target === "Front next", events);
    },
    uuid(reading) {
      const event = code(readings, reading, 6);
      return { service: wasm.service(event), characteristic: wasm.characteristic(event) };
    },
    session() {
      const native = new wasm.Session();
      function snapshot() {
        const value = native.snapshot();
        value.phase = phases[value.phase];
        value.problem = problems[value.problem];
        value.leftCell = cells[value.leftCell];
        value.rightCell = cells[value.rightCell];
        value.demoProfile = value.demoProfile ? JSON.parse(value.demoProfile) : null;
        return immutable(value);
      }
      function apply(event, bytes = empty, initial = false) {
        native.apply(event, bytes, initial);
        return snapshot();
      }
      return {
        get snapshot() { return snapshot(); },
        connect: () => apply(1),
        ready: () => apply(2),
        disconnect: () => apply(3),
        unsupported: () => apply(4),
        failed: () => apply(5),
        receive(reading, bytes, initial = false) {
          if (!(bytes instanceof Uint8Array)) throw new TypeError("Expected Uint8Array");
          return apply(code(readings, reading, 6), bytes, initial);
        },
        simulate(scenario) {
          native.simulate(code(scenarios, scenario, 1));
          return snapshot();
        },
        close() {
          if (!native.isDeleted()) native.delete();
        },
      };
    },
  };
  return api;
}
