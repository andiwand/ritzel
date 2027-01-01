import Di2C

public enum Phase: Int32, Sendable {
    case idle, connecting, connected, wrongDevice, connectionFailed
}

public enum Problem: Int32, Sendable {
    case none, outOfOrder, invalidLength, invalidValue
}

public enum Scenario: Int32, Sendable {
    case ride = 1, lowBattery, missing, disconnected, failure, wrongDevice, badPacket
}

public enum Reading: Int32, Sendable {
    case battery = 6, gears, model, firmware

    public var service: String { String(cString: di2_service(rawValue)) }
    public var characteristic: String { String(cString: di2_characteristic(rawValue)) }
}

public struct Gear: Equatable, Sendable {
    public let number: Int
    public let count: Int

    fileprivate init?(_ number: Int32, _ count: Int32) {
        guard number > 0 else { return nil }
        self.number = Int(number)
        self.count = Int(count)
    }
}

public enum CellLevel: Int32, Sendable {
    case low = 1, medium, high
}

public struct Snapshot: Equatable, Sendable {
    public let phase: Phase
    public let problem: Problem
    public let simulated: Bool
    public let battery: Int?
    public let leftCell: CellLevel?
    public let rightCell: CellLevel?
    public let rear: Gear?
    public let unverifiedFront: Gear?
    public let model: String?
    public let firmware: String?
    public let shiftMode: String?
    public let chainrings: String?
    public let cassette: String?
    public let demoProfileJSON: String?

    fileprivate init(_ value: di2_state) {
        var copy = value
        let demo = String(cString: di2_demo_profile(&copy))
        demoProfileJSON = demo.isEmpty ? nil : demo
        phase = Phase(rawValue: value.phase)!
        problem = Problem(rawValue: value.error)!
        simulated = value.simulated != 0
        battery = value.has_battery == 0 ? nil : Int(value.battery)
        leftCell = CellLevel(rawValue: value.left_cell)
        rightCell = CellLevel(rawValue: value.right_cell)
        rear = Gear(value.rear, value.rear_count)
        unverifiedFront = Gear(value.unverified_front, value.front_count)
        shiftMode = withUnsafeBytes(of: value.shift_mode) { Self.identifier($0) }
        chainrings = withUnsafeBytes(of: value.chainrings) { Self.identifier($0) }
        cassette = withUnsafeBytes(of: value.cassette) { Self.identifier($0) }
        model = withUnsafeBytes(of: value.model) { Self.identifier($0) }
        firmware = withUnsafeBytes(of: value.firmware) { Self.identifier($0) }
    }

    private static func identifier(_ bytes: UnsafeRawBufferPointer) -> String? {
        let text = bytes.prefix { $0 != 0 }
        return text.isEmpty ? nil : String(decoding: text, as: UTF8.self)
    }
}

/// One value per connection attempt. Send callbacks in order.
public struct Session {
    private var state = di2_state()

    public init() {}

    public var snapshot: Snapshot { Snapshot(state) }

    public mutating func connect() { signal(DI2_CONNECT) }
    public mutating func ready() { signal(DI2_READY) }
    public mutating func disconnect() { signal(DI2_DISCONNECT) }
    public mutating func unsupported() { signal(DI2_UNSUPPORTED) }
    public mutating func failed() { signal(DI2_FAILED) }

    public mutating func simulate(_ scenario: Scenario) {
        di2_simulate(&state, scenario.rawValue)
    }

    /// Set `initial` for a discovery read. It never replaces an earlier notification.
    public mutating func receive(_ reading: Reading, _ value: [UInt8], initial: Bool = false) {
        let apply = initial ? di2_apply_initial : di2_apply
        value.withUnsafeBufferPointer {
            apply(&state, reading.rawValue, $0.baseAddress, UInt32(clamping: $0.count))
        }
    }

    private mutating func signal(_ event: di2_event) {
        di2_apply(&state, Int32(event.rawValue), nil, 0)
    }
}
