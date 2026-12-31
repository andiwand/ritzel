package at.stefl.ritzel.core

/** How full a battery is, in percent. */
@JvmInline
value class Battery(val percent: Int) {
    init {
        require(percent in 0..100) { "$percent %" }
    }

    /** Time to charge it before the next longer ride. */
    val low: Boolean
        get() = percent <= 20
}
