import { createDi2, type Snapshot } from "@ritzel/di2";

const api = await createDi2();
const session = api.session();
try {
  const snapshot: Snapshot = session.simulate("lowBattery");
  if (!snapshot.simulated || snapshot.battery !== 12 || snapshot.rear?.count !== 12) {
    throw new Error("Unexpected simulator state from packed module");
  }
} finally {
  session.close();
}
