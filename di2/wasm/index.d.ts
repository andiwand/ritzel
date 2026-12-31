export type Reading = "battery" | "gears" | "model" | "firmware";
export type Scenario = "ride" | "lowBattery" | "missing" | "disconnected" | "failure" | "wrongDevice" | "badPacket";
export interface Gear {
  readonly number: number;
  readonly count: number;
}
export interface Snapshot {
  readonly phase: "idle" | "connecting" | "connected" | "wrongDevice" | "connectionFailed";
  readonly problem: "none" | "outOfOrder" | "invalidLength" | "invalidValue";
  readonly simulated: boolean;
  readonly battery: number | null;
  readonly rear: Gear | null;
  readonly unverifiedFront: Gear | null;
  readonly model: string | null;
  readonly firmware: string | null;
}
export interface Session {
  readonly snapshot: Snapshot;
  connect(): Snapshot;
  ready(): Snapshot;
  disconnect(): Snapshot;
  unsupported(): Snapshot;
  failed(): Snapshot;
  receive(reading: Reading, value: Uint8Array): Snapshot;
  simulate(scenario: Scenario): Snapshot;
  close(): void;
}
export interface Di2 {
  uuid(reading: Reading): { service: string; characteristic: string };
  session(): Session;
}
export function createDi2(options?: { wasmURL?: string | URL }): Promise<Di2>;
