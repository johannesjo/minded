package com.minded.minded.sleepwinddown

import com.minded.minded.data.defaultSyncData
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Calendar

/** The same nights as sleepWindDown.util.test.ts: both sides must agree. */
class SleepWindDownWindowTest {
    private fun cfg(start: String, end: String, enabled: Boolean = true) = defaultSyncData.cfg.copy(
        sleepWindDown = mapOf(
            "enabled" to enabled,
            "days" to (0..6).associate { it.toString() to mapOf("start" to start, "end" to end) },
        )
    )

    private fun at(day: Int, hour: Int, minute: Int = 0): Long =
        Calendar.getInstance().apply {
            clear()
            set(2024, Calendar.JANUARY, day, hour, minute)
        }.timeInMillis

    private val nightly = cfg("22:00", "07:00")

    @Test
    fun `an evening after bedtime is tonight`() {
        assertEquals("2024-01-15", SleepWindDownWindow.resolveNightId(nightly, at(15, 23)))
        assertEquals("2024-01-15", SleepWindDownWindow.resolveNightId(nightly, at(15, 22)))
    }

    @Test
    fun `the small hours still belong to the evening before`() {
        assertEquals("2024-01-15", SleepWindDownWindow.resolveNightId(nightly, at(16, 0, 5)))
    }

    @Test
    fun `daytime and wake time are no night`() {
        assertNull(SleepWindDownWindow.resolveNightId(nightly, at(15, 12)))
        assertNull(SleepWindDownWindow.resolveNightId(nightly, at(16, 7)))
    }

    @Test
    fun `off, missing or malformed is no night`() {
        assertNull(SleepWindDownWindow.resolveNightId(cfg("22:00", "07:00", enabled = false), at(15, 23)))
        assertNull(SleepWindDownWindow.resolveNightId(defaultSyncData.cfg.copy(sleepWindDown = null), at(15, 23)))
        assertNull(SleepWindDownWindow.resolveNightId(cfg("25:00", "07:00"), at(15, 23)))
        assertNull(SleepWindDownWindow.resolveNightId(cfg("22:00", "22:00"), at(15, 23)))
    }
}
