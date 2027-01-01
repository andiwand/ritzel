import { createDi2, type BikeLink, type Snapshot } from "@ritzel/di2";

const api = await createDi2();
const lever = { slot: 0, liveX: 5, liveY: 4 };
if (api.checkSwitch(lever, { ...lever, liveY: 9 }, []) !== "incomplete") {
  throw new Error("Missing switch trial support");
}
const link: BikeLink = api.simulator();
const unsubscribe = link.observe(() => {});
if ((await link.connect()).snapshot.demoProfile?.components.length !== 5) {
  throw new Error("Missing simulated components");
}
unsubscribe();
link.close();
const session = api.session();
try {
  session.connect();
  session.ready();
  session.receive("battery", Uint8Array.of(0));
  if (session.receive("battery", Uint8Array.of(70), true).battery !== 0) {
    throw new Error("Initial read replaced a notification");
  }
  const snapshot: Snapshot = session.simulate("lowBattery");
  if (!snapshot.simulated || snapshot.battery !== 12 || snapshot.rear?.count !== 12) {
    throw new Error("Unexpected simulator state from packed module");
  }
} finally {
  session.close();
}
