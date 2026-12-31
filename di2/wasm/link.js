// The chooser owns scanning. Never expose the BluetoothDevice, its name, or browser error text.
export function bluetoothSupport() {
  if (globalThis.isSecureContext === false) return "insecure";
  return typeof globalThis.navigator?.bluetooth?.requestDevice === "function"
    ? "available" : "unsupported";
}

function observeState(initial) {
  let current = initial;
  const observers = new Set();
  return {
    get state() { return current; },
    publish(next) {
      current = next;
      for (const listener of [...observers]) {
        if (current !== next) break; // an observer disconnected synchronously
        if (observers.has(listener)) listener(next);
      }
      return current;
    },
    observe(listener) {
      observers.add(listener);
      listener(current);
      return () => observers.delete(listener);
    },
    clear() { observers.clear(); },
  };
}

function linkState(status, snapshot, issue = null) {
  return Object.freeze({ status, snapshot, issue });
}

export function simulator(api, initial = "ride") {
  const session = api.session();
  let scenario = initial;
  let closed = false;
  const feed = observeState(linkState("idle", session.simulate("disconnected")));

  function show(next) {
    if (closed) throw new Error("Link closed");
    const snapshot = session.simulate(next);
    scenario = next;
    const status = { connected: "connected", idle: "lost", wrongDevice: "failed",
      connectionFailed: "failed" }[snapshot.phase];
    const issue = { wrongDevice: "wrongDevice", connectionFailed: "connectionFailed" }[snapshot.phase];
    return feed.publish(linkState(status, snapshot, issue));
  }

  function disconnect() {
    if (closed) return feed.state;
    return feed.publish(linkState("idle", session.simulate("disconnected")));
  }

  return {
    get state() { return feed.state; },
    observe: feed.observe,
    async scan() {
      if (closed) throw new Error("Link closed");
      return feed.publish(linkState("selected", session.simulate("disconnected")));
    },
    async connect() { return show(scenario); },
    show,
    disconnect,
    close() {
      if (closed) return;
      closed = true;
      feed.clear();
      feed.publish(linkState("idle", session.simulate("disconnected")));
      session.close();
    },
  };
}

function issueFor(error) {
  if (error?.name === "SecurityError" || error?.name === "NotAllowedError") return "permission";
  if (error?.name === "NotFoundError") return "wrongDevice";
  return "connectionFailed";
}

// Every attempt owns its listeners and timeout. A delayed result can never update a newer session.
export function bluetooth(api, advertisedService) {
  const empty = emptySnapshot();
  const feed = observeState(linkState("idle", empty));
  let selected = null;
  let active = null;
  let closed = false;

  function emptySnapshot() {
    const session = api.session();
    try { return session.snapshot; } finally { session.close(); }
  }

  function stop(status, issue = null, forget = false) {
    const previous = active;
    active = null;
    if (forget) selected = null;
    let snapshot = empty;
    if (previous) {
      previous.cancel();
      clearTimeout(previous.timer);
      for (const remove of previous.listeners) remove();
      const session = previous.session;
      if (status === "failed" && previous.device) {
        snapshot = issue === "wrongDevice" ? session.unsupported() : session.failed();
      } else {
        snapshot = session.disconnect();
      }
      session.close();
      if (previous.device?.gatt) previous.device.gatt.disconnect();
    }
    return feed.publish(linkState(status, snapshot, issue));
  }

  function disconnect() {
    return closed ? feed.state : stop("idle", null, true);
  }

  function start() {
    let cancel;
    const cancelled = new Promise(resolve => { cancel = resolve; });
    const attempt = { session: api.session(), listeners: [], cancelled, cancel };
    active = attempt;
    return attempt;
  }

  async function scan() {
    if (closed) throw new Error("Link closed");
    if (active) return feed.state;
    selected = null;
    const support = bluetoothSupport();
    if (support !== "available") return stop("failed", support, true);
    const attempt = start();
    feed.publish(linkState("choosing", attempt.session.snapshot));
    if (active !== attempt) return feed.state;
    try {
      // requestDevice must run in the click handler, before awaiting anything else.
      const choice = navigator.bluetooth.requestDevice({
        filters: [{ services: [advertisedService] }, { services: [api.uuid("gears").service] }],
        optionalServices: [api.uuid("battery").service, api.uuid("model").service],
      });
      const device = await Promise.race([choice, attempt.cancelled]);
      if (active !== attempt) return feed.state;
      selected = device;
      return stop("selected");
    } catch (error) {
      if (active !== attempt) return feed.state;
      if (error?.name === "NotFoundError") return stop("idle", "cancelled", true);
      return stop("failed", issueFor(error), true);
    }
  }

  function listen(attempt, target, type, listener) {
    target.addEventListener(type, listener);
    attempt.listeners.push(() => target.removeEventListener(type, listener));
  }

  async function open(attempt) {
    const { device, session } = attempt;
    const server = await device.gatt.connect();
    if (active !== attempt) {
      if (active?.device !== device) server.disconnect();
      return;
    }
    const services = new Map();
    async function characteristic(key) {
      const id = api.uuid(key);
      if (!services.has(id.service)) {
        const service = await server.getPrimaryService(id.service);
        if (active !== attempt) return;
        services.set(id.service, service);
      }
      return services.get(id.service).getCharacteristic(id.characteristic);
    }

    function receive(key, view) {
      if (active !== attempt || !view) return;
      const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      feed.publish(linkState("connected", session.receive(key, bytes)));
    }

    const gears = await characteristic("gears");
    if (active !== attempt) return;
    if (!gears.properties.notify && !gears.properties.indicate && !gears.properties.read) {
      stop("failed", "wrongDevice", true);
      return;
    }
    session.ready();
    // GATT operations must be serial. Only the gear characteristic is required.
    for (const key of ["gears", "battery", "model", "firmware"]) {
      if (active !== attempt) return;
      try {
        const item = key === "gears" ? gears : await characteristic(key);
        if (active !== attempt) return;
        let stream = (key === "gears" || key === "battery") &&
          (item.properties.notify || item.properties.indicate);
        if (stream) {
          const onChange = event => receive(key, event.target.value);
          listen(attempt, item, "characteristicvaluechanged", onChange);
          try {
            await item.startNotifications();
          } catch (error) {
            item.removeEventListener("characteristicvaluechanged", onChange);
            stream = false;
            if (!item.properties.read) throw error;
          }
        }
        if (active !== attempt) return;
        if (item.properties.read) {
          try {
            const value = await item.readValue();
            if (active !== attempt) return;
            // A notification may already have supplied a newer reading.
            const field = key === "gears" ? "rear" : key;
            if (session.snapshot[field] === null) receive(key, value);
          } catch (error) {
            if (!stream) throw error;
          }
        }
      } catch (error) {
        if (key === "gears" || !server.connected) throw error;
        // An optional characteristic may be missing or unreadable.
      }
    }
    if (active === attempt) {
      clearTimeout(attempt.timer);
      feed.publish(linkState("connected", session.snapshot));
    }
  }

  async function connect() {
    if (closed) throw new Error("Link closed");
    if (active) return feed.state;
    if (!selected) {
      const choice = await scan();
      if (choice !== feed.state || choice.status !== "selected") return feed.state;
    }
    if (!selected || closed || active) return feed.state;
    const attempt = start();
    attempt.device = selected;
    const { device, session } = attempt;
    listen(attempt, device, "gattserverdisconnected", () => {
      if (active === attempt) stop("lost");
    });
    attempt.timer = setTimeout(() => {
      if (active === attempt) stop("failed", "timeout");
    }, 20000);
    feed.publish(linkState("connecting", session.connect()));
    if (active !== attempt) return feed.state;
    try {
      await Promise.race([open(attempt), attempt.cancelled]);
    } catch (error) {
      if (active === attempt) {
        const issue = issueFor(error);
        return stop("failed", issue, issue === "wrongDevice" || issue === "permission");
      }
    }
    return feed.state;
  }

  globalThis.addEventListener?.("pagehide", disconnect);
  return {
    get state() { return feed.state; },
    observe: feed.observe,
    scan,
    connect,
    disconnect,
    close() {
      if (closed) return;
      closed = true;
      globalThis.removeEventListener?.("pagehide", disconnect);
      feed.clear();
      stop("idle", null, true);
    },
  };
}
