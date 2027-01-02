export type Reading = "battery" | "gears" | "model" | "firmware";
export type Scenario = "ride" | "lowBattery" | "missing" | "disconnected" | "failure" | "wrongDevice" | "badPacket";
export interface Gear {
  readonly number: number;
  readonly count: number;
}
export interface DemoProfile {
  readonly simulated: true;
  readonly components: readonly {
    readonly role: "rearDerailleur" | "frontDerailleur" | "leftShifter" | "rightShifter" | "battery";
    readonly model: string;
    readonly firmware: string;
    readonly bluetoothFirmware?: string;
  }[];
  readonly settings: {
    readonly chainrings: readonly number[];
    readonly modes: { readonly S1: string; readonly S2: string };
    readonly multiShift: boolean;
    readonly wireless: readonly string[];
    readonly adjustment: { readonly front: number; readonly rear: number };
  };
  /** Demo values only. Never use as a backup. */
  readonly examples: {
    readonly activeMode: string;
    readonly shiftSpeed: string;
    readonly shiftLimit: number;
    readonly buttons: Readonly<Record<"leftX" | "leftY" | "rightX" | "rightY", string>>;
  };
}
export type Cell = "low" | "medium" | "high" | null;
export interface Snapshot {
  readonly phase: "idle" | "connecting" | "connected" | "wrongDevice" | "connectionFailed";
  readonly problem: "none" | "outOfOrder" | "invalidLength" | "invalidValue";
  readonly simulated: boolean;
  readonly battery: number | null;
  readonly shiftMode: "Manual" | "S1" | "S2" | null;
  readonly chainrings: string | null;
  readonly cassette: string | null;
  readonly leftCell: Cell;
  readonly rightCell: Cell;
  readonly rear: Gear | null;
  readonly unverifiedFront: Gear | null;
  readonly model: string | null;
  readonly firmware: string | null;
  readonly demoProfile: DemoProfile | null;
}
export interface Session {
  readonly snapshot: Snapshot;
  connect(): Snapshot;
  ready(): Snapshot;
  disconnect(): Snapshot;
  unsupported(): Snapshot;
  failed(): Snapshot;
  receive(reading: Reading, value: Uint8Array, initial?: boolean): Snapshot;
  simulate(scenario: Scenario): Snapshot;
  close(): void;
}
export type Lever = { slot: number; liveX: number; liveY: number };
export interface Di2 {
  parseSetting(frame: Uint8Array): { name: string; value: string } | null;
  parseUnitReply(reply: Uint8Array): { name: string; value: string } | null;
  parseUnitWrite(command: Uint8Array): { name: string; value: string } | null;
  parseFrontExchange(request: Uint8Array, parameters: Uint8Array): { name: string; value: string } | null;
  parseRearResponse(request: Uint8Array, response: Uint8Array): { name: string; value: string } | null;
  readLever(slot: number, events: readonly Uint8Array[]):
    { slot: number; liveX: number; liveY: number; version: "4.3.0" } | null;
  checkSwitch(before: Lever, after: Lever, events: readonly Uint8Array[]):
    "incomplete" | "conflict" | "responseMatches";
  checkLeftX(
    before: { slot: number; liveX: number; liveY: number; target: "Front next" | "Front up" },
    events: readonly Uint8Array[]
  ): "incomplete" | "conflict" | "responseMatches";
  bluetooth(): BikeLink;
  simulator(scenario?: Scenario): Simulator;
  uuid(reading: Reading): { service: string; characteristic: string };
  session(): Session;
}
export type LinkIssue = "insecure" | "unsupported" | "permission" | "cancelled" | "wrongDevice" | "connectionFailed" | "timeout";
export interface LinkState {
  readonly status: "idle" | "choosing" | "selected" | "connecting" | "connected" | "lost" | "failed";
  readonly issue: LinkIssue | null;
  readonly snapshot: Snapshot;
}
export interface BikeLink {
  readonly state: LinkState;
  observe(listener: (state: LinkState) => void): () => void;
  scan(): Promise<LinkState>;
  connect(): Promise<LinkState>;
  disconnect(): LinkState;
  close(): void;
}
export interface Simulator extends BikeLink {
  show(scenario: Scenario): LinkState;
}
export function bluetoothSupport(): "available" | "insecure" | "unsupported";
export function createDi2(options?: { wasmURL?: string | URL }): Promise<Di2>;
