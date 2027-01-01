package at.stefl.ritzel.di2

import java.util.UUID

enum class Phase {
    IDLE,
    CONNECTING,
    CONNECTED,
    WRONG_DEVICE,
    CONNECTION_FAILED,
}

enum class Problem {
    NONE,
    OUT_OF_ORDER,
    INVALID_LENGTH,
    INVALID_VALUE,
}

enum class Scenario(internal val code: Int) {
    RIDE(1),
    LOW_BATTERY(2),
    MISSING(3),
    DISCONNECTED(4),
    FAILURE(5),
    WRONG_DEVICE(6),
    BAD_PACKET(7),
}

enum class Reading(internal val code: Int) {
    BATTERY(6),
    GEARS(7),
    MODEL(8),
    FIRMWARE(9);

    val service: UUID
        get() = UUID.fromString(Native.uuid(code, true))

    val characteristic: UUID
        get() = UUID.fromString(Native.uuid(code, false))
}

data class Gear(val number: Int, val count: Int)

enum class CellLevel {
    LOW,
    MEDIUM,
    HIGH,
}

data class Snapshot(
    val phase: Phase = Phase.IDLE,
    val problem: Problem = Problem.NONE,
    val simulated: Boolean = false,
    val battery: Int? = null,
    val rear: Gear? = null,
    val unverifiedFront: Gear? = null,
    val model: String? = null,
    val firmware: String? = null,
    val demoProfileJson: String? = null,
    val leftCell: CellLevel? = null,
    val rightCell: CellLevel? = null,
    val shiftMode: String? = null,
    val chainrings: String? = null,
    val cassette: String? = null,
)

/** Use one session per connection attempt. Send callbacks in order on one thread. */
class Session {
    private val storage = ByteArray(Native.size())
    var snapshot: Snapshot = Snapshot()
        private set

    fun connect() = applyEvent(1)

    fun ready() = applyEvent(2)

    fun disconnect() = applyEvent(3)

    fun unsupported() = applyEvent(4)

    fun failed() = applyEvent(5)

    /** Set [initial] for a discovery read. It never replaces an earlier notification. */
    fun receive(reading: Reading, value: ByteArray, initial: Boolean = false) =
        applyEvent(reading.code, value, initial)

    fun simulate(scenario: Scenario) = applyEvent(-scenario.code)

    private fun applyEvent(
        event: Int,
        value: ByteArray? = null,
        initial: Boolean = false,
    ): Snapshot {
        val raw = Native.step(storage, event, value, initial)
        snapshot =
            Snapshot(
                Phase.entries[raw.phase],
                Problem.entries[raw.error],
                raw.simulated,
                raw.battery.takeIf { it >= 0 },
                if (raw.rear == 0) null else Gear(raw.rear, raw.rearCount),
                if (raw.front == 0) null else Gear(raw.front, raw.frontCount),
                raw.model.ifEmpty { null },
                raw.firmware.ifEmpty { null },
                raw.demoProfileJson.ifEmpty { null },
                CellLevel.entries.getOrNull(raw.leftCell - 1),
                CellLevel.entries.getOrNull(raw.rightCell - 1),
                raw.shiftMode.ifEmpty { null },
                raw.chainrings.ifEmpty { null },
                raw.cassette.ifEmpty { null },
            )
        return snapshot
    }
}

private class Raw(
    val phase: Int,
    val error: Int,
    val simulated: Boolean,
    val battery: Int,
    val rear: Int,
    val rearCount: Int,
    val front: Int,
    val frontCount: Int,
    val leftCell: Int,
    val rightCell: Int,
    val model: String,
    val firmware: String,
    val demoProfileJson: String,
    val shiftMode: String,
    val chainrings: String,
    val cassette: String,
)

private object Native {
    init {
        System.loadLibrary("ritzel_di2")
    }

    external fun size(): Int

    external fun step(storage: ByteArray, event: Int, value: ByteArray?, initial: Boolean): Raw

    external fun uuid(event: Int, service: Boolean): String
}
