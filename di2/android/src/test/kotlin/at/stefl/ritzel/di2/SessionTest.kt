package at.stefl.ritzel.di2

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionTest {
    @Test
    fun gearLabels() {
        val session = Session()
        session.connect()
        session.ready()
        val packet = byteArrayOf(0, 5, -1, 2, 2, 7, 12, 0, 0, 0, 0, -8, 8, 6, 0, 18, 0)
        val live = session.receive(Reading.GEARS, packet)
        assertEquals("S1", live.shiftMode)
        assertEquals("50 - 34T", live.chainrings)
        assertEquals("11 - 34T", live.cassette)
        assertNull(session.disconnect().shiftMode)
    }

    @Test
    fun initialReadKeepsNotification() {
        val session = Session()
        session.connect()
        session.ready()
        assertEquals(70, session.receive(Reading.BATTERY, byteArrayOf(70), initial = true).battery)
        session.receive(Reading.BATTERY, byteArrayOf(0))
        assertEquals(0, session.receive(Reading.BATTERY, byteArrayOf(70), initial = true).battery)
    }

    @Test
    fun demoAndLiveAreSeparate() {
        val session = Session()
        val demo = session.simulate(Scenario.RIDE)
        assertTrue(demo.simulated)
        assertEquals(86, demo.battery)
        assertEquals(Gear(7, 12), demo.rear)
        assertEquals("RD-R7150", demo.model)
        assertTrue(demo.demoProfileJson!!.contains("BT-DN300"))
        assertEquals(Phase.CONNECTING, session.connect().phase)
        assertNull(session.ready().battery)
        assertNull(session.snapshot.demoProfileJson)
        assertEquals(0, session.receive(Reading.BATTERY, byteArrayOf(0)).battery)
        assertEquals("4.1", session.receive(Reading.FIRMWARE, "4.1".encodeToByteArray()).firmware)
        val packet = ByteArray(17)
        packet[5] = 8
        packet[6] = 12
        val live = session.receive(Reading.GEARS, packet)
        assertEquals(Gear(8, 12), live.rear)
        assertNull(live.unverifiedFront)
        val cells = session.receive(Reading.GEARS, byteArrayOf(6, 0x12, 0x11, 0, 0, 7))
        assertEquals(CellLevel.LOW, cells.leftCell)
        assertEquals(CellLevel.HIGH, cells.rightCell)
        assertEquals(
            Problem.INVALID_LENGTH,
            session.receive(Reading.MODEL, ByteArray(1024)).problem,
        )
        assertEquals(Snapshot(), session.disconnect())
        assertEquals(
            "00002ac1-5348-494d-414e-4f5f424c4500",
            Reading.GEARS.characteristic.toString(),
        )
    }
}
