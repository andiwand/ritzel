package at.stefl.ritzel.core

import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class BatteryTest {
    @Test
    fun lowFromTwentyPercentOn() {
        assertTrue(Battery(20).low)
        assertFalse(Battery(21).low)
    }

    @Test
    fun nonsenseIsRefused() {
        assertThrows(IllegalArgumentException::class.java) { Battery(101) }
    }
}
