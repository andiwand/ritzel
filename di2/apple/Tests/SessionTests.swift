import XCTest
import RitzelDi2

final class SessionTests: XCTestCase {
    func testGearLabels() {
        var session = Session()
        session.connect()
        session.ready()
        session.receive(.gears, [0, 5, 255, 2, 2, 7, 12, 0, 0, 0, 0, 248, 8, 6, 0, 18, 0])
        XCTAssertEqual(session.snapshot.shiftMode, "S1")
        XCTAssertEqual(session.snapshot.chainrings, "50 - 34T")
        XCTAssertEqual(session.snapshot.cassette, "11 - 34T")
        session.disconnect()
        XCTAssertNil(session.snapshot.shiftMode)
    }

    func testInitialReadKeepsNotification() {
        var session = Session()
        session.connect()
        session.ready()
        session.receive(.battery, [70], initial: true)
        XCTAssertEqual(session.snapshot.battery, 70)
        session.receive(.battery, [0])
        session.receive(.battery, [70], initial: true)
        XCTAssertEqual(session.snapshot.battery, 0)
    }

    func testReadings() {
        var session = Session()
        session.simulate(.ride)
        XCTAssertTrue(session.snapshot.simulated)
        XCTAssertEqual(session.snapshot.battery, 86)
        XCTAssertEqual(session.snapshot.rear?.number, 7)
        XCTAssertEqual(session.snapshot.unverifiedFront?.number, 1)
        XCTAssertEqual(session.snapshot.model, "RD-R7150")
        XCTAssertTrue(session.snapshot.demoProfileJSON?.contains("ST-R7170-L") == true)
        session.connect()
        session.ready()
        XCTAssertFalse(session.snapshot.simulated)
        XCTAssertNil(session.snapshot.demoProfileJSON)
        XCTAssertNil(session.snapshot.battery)
        session.receive(.battery, [0])
        XCTAssertEqual(session.snapshot.battery, 0)
        session.receive(.firmware, Array("4.1".utf8))
        XCTAssertEqual(session.snapshot.firmware, "4.1")
        var packet = [UInt8](repeating: 0, count: 17)
        packet[5] = 8
        packet[6] = 12
        session.receive(.gears, packet)
        XCTAssertEqual(session.snapshot.rear?.number, 8)
        XCTAssertNil(session.snapshot.unverifiedFront)
        session.receive(.gears, [6, 0x12, 0x11, 0, 0, 7])
        XCTAssertEqual(session.snapshot.leftCell, .low)
        XCTAssertEqual(session.snapshot.rightCell, .high)
        session.receive(.gears, [])
        XCTAssertEqual(session.snapshot.problem, .invalidLength)
        session.disconnect()
        XCTAssertEqual(session.snapshot, Session().snapshot)
        XCTAssertEqual(Reading.gears.characteristic, "00002ac1-5348-494d-414e-4f5f424c4500")
    }
}
