package com.minded.minded.widget

import org.junit.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class WidgetPromptsTest {

    // Any real epoch day works; the value is arbitrary but fixed for determinism.
    private val day = 20_642L

    @Test
    fun `waking hours draw from the waking pool`() {
        // The app's light window (06:00–19:00), edges included, draws from the one
        // widget-safe pool.
        for (hour in intArrayOf(6, 9, 12, 16, 18)) {
            val prompt = WidgetPrompts.promptForMoment(day, hour, 0)
            assertTrue(prompt in WidgetPrompts.WAKING_PROMPTS, "hour $hour: $prompt")
        }
    }

    @Test
    fun `night shows no words - the moon carries the card alone`() {
        // Night is the app's 19:00–06:00, so the evening hours (19, 20) that used
        // to carry a line are now wordless with the moon.
        for (hour in intArrayOf(19, 20, 21, 23, 0, 4, 5)) {
            assertNull(WidgetPrompts.promptForMoment(day, hour, 0), "hour $hour")
        }
    }

    @Test
    fun `text exists exactly when the sky is light`() {
        // The near-black prompt text is only legible on the day sky. The slot
        // boundaries are built from SunWidgetPhase's constants so this holds by
        // construction - this guards the construction (e.g. someone reintroducing
        // a local night constant).
        for (hour in 0..23) {
            assertEquals(
                SunWidgetPhase.forHour(hour) == SunWidgetPhase.DAY,
                WidgetPrompts.promptForMoment(day, hour, 0) != null,
                "hour $hour",
            )
        }
    }

    @Test
    fun `out of range hours wrap around the clock`() {
        assertEquals(
            WidgetPrompts.promptForMoment(day, 9, 0),
            WidgetPrompts.promptForMoment(day, 33, 0),
        )
        assertNull(WidgetPrompts.promptForMoment(day, -1, 0))
    }

    @Test
    fun `the line holds across its 15-minute slot, then steps at the edge`() {
        // Deterministic within a slot: Glance recompositions on launcher events
        // must never visibly shuffle the text mid-slot. It steps only at the edge,
        // so a return a slot or more later tends to find a fresh line.
        val slot = WidgetPrompts.promptForMoment(day, 10, 0)
        assertEquals(slot, WidgetPrompts.promptForMoment(day, 10, 7))
        assertEquals(slot, WidgetPrompts.promptForMoment(day, 10, 14))
        assertNotEquals(slot, WidgetPrompts.promptForMoment(day, 10, 15))
    }

    @Test
    fun `the line steps one per slot, never repeating inside a waking day`() {
        // One step per 15-minute slot, no repeats at all within a day. This
        // replaced a per-day char-sum seed that skipped entries and repeated
        // across X9→X0 date rollovers.
        //
        // It used to walk WAKING_PROMPTS.size slots from 06:00 and assert the
        // whole pool appeared, which held only while the pool was smaller than
        // one waking window. The window is 13 h = 52 slots and the pool has long
        // since outgrown it, so that walk ran past 19:00 and collected nulls.
        // The invariant that actually matters is the one a user can experience:
        // inside a single day the line never comes back round. Full coverage is
        // the next test's job (across days, at a fixed time).
        val slotsPerWakingDay =
            (SunWidgetPhase.NIGHT_START - SunWidgetPhase.DAY_START) * 60 / WidgetPrompts.SLOT_MINUTES
        // The claim in this test's name only holds while the pool is at least a
        // day's worth of slots; below that the index wraps before dusk and lines
        // genuinely do repeat. Assert the precondition rather than quietly
        // shortening the walk to fit - a `minOf` here would let the pool shrink
        // to half a day and still show green.
        assertTrue(
            WidgetPrompts.WAKING_PROMPTS.size >= slotsPerWakingDay,
            "pool (${WidgetPrompts.WAKING_PROMPTS.size}) is smaller than a waking day ($slotsPerWakingDay slots), so lines repeat before dusk",
        )
        val lines = (0 until slotsPerWakingDay).map { i ->
            val min = SunWidgetPhase.DAY_START * 60 + i * WidgetPrompts.SLOT_MINUTES
            WidgetPrompts.promptForMoment(day, min / 60, min % 60)
        }
        assertEquals(slotsPerWakingDay, lines.distinct().size)
        lines.zipWithNext { a, b -> assertNotEquals(a, b, "adjacent slots repeat") }
    }

    @Test
    fun `a fixed time of day walks the whole pool across days`() {
        // The bug this guards: with a plain slot count the daily advance was
        // 96 % size, which shared a factor of 3 with a 15-line pool, so a glance
        // at the same time each day only ever surfaced 5 of 15 lines. DAILY_STRIDE
        // (97, prime) is coprime with the pool size, so consecutive days at a
        // fixed clock time cover every line. Sample one line per day for `size`
        // days at a fixed waking time.
        val n = WidgetPrompts.WAKING_PROMPTS.size
        val lines = (0 until n).map { d ->
            WidgetPrompts.promptForMoment(day + d, 9, 0)
        }
        assertEquals(n, lines.distinct().size, "a fixed time of day misses lines")
    }

    @Test
    fun `every line fits the card and says something`() {
        for (prompt in WidgetPrompts.WAKING_PROMPTS) {
            assertTrue(prompt.isNotBlank())
            assertTrue(
                prompt.length <= WidgetPrompts.MAX_PROMPT_LENGTH,
                "too long for the card (${prompt.length}): $prompt",
            )
        }
        assertTrue(WidgetPrompts.WAKING_PROMPTS.isNotEmpty())
    }

    @Test
    fun `isWidgetSafeLine allow-lists exactly the shown lines`() {
        // The deep link is validated against this, so only a line the widget
        // actually shows can reach the WebView location.
        assertTrue(WidgetPrompts.isWidgetSafeLine("Feel both feet on the floor."))
        assertTrue(WidgetPrompts.isWidgetSafeLine("How about a deep breath?"))
        // A widget-safe question is shown in its displayed form, "?" included.
        assertTrue(WidgetPrompts.isWidgetSafeLine("What is already enough about this moment?"))
        // A question NOT on the widget's curated list, and junk.
        assertFalse(WidgetPrompts.isWidgetSafeLine("What went well today?"))
        assertFalse(WidgetPrompts.isWidgetSafeLine(""))
        assertFalse(WidgetPrompts.isWidgetSafeLine("/?sun=open"))
    }

    // The fixed-clock fallback (a zone with no place): the same one schedule.
    private val utc = java.time.ZoneId.of("UTC")
    private fun utcAt(h: Int, m: Int): Long =
        java.time.ZonedDateTime.of(2026, 6, 21, h, m, 0, 0, utc).toInstant().toEpochMilli()
    private fun minutesUntilNextChange(h: Int, m: Int): Int =
        ((WidgetPrompts.nextChangeMillis(utcAt(h, m), utc) - utcAt(h, m)) / 60_000L).toInt()

    @Test
    fun `by day the schedule steps to the next 15-minute slot`() {
        assertEquals(15, minutesUntilNextChange(9, 0))
        assertEquals(8, minutesUntilNextChange(9, 7))
        assertEquals(1, minutesUntilNextChange(9, 14))
        // The last day slot steps onto night (the moon) at 19:00.
        assertEquals(10, minutesUntilNextChange(18, 50))
    }

    @Test
    fun `across the night a single alarm spans to the first line of day`() {
        // 05:30 -> first line at day-start 06:00.
        assertEquals(30, minutesUntilNextChange(5, 30))
        // 22:00 -> day-start 06:00 next day = 8 hours.
        assertEquals(8 * 60, minutesUntilNextChange(22, 0))
        // 19:00 (night start) -> the nightfall face first gives way to deep night
        // as the clock's afterglow drains past the threshold (~20:18).
        assertTrue(minutesUntilNextChange(19, 0) in 78..80)
        // ...and from deep night, one alarm to the 06:00 day-start.
        assertEquals((6 + 24 - 21) * 60, minutesUntilNextChange(21, 0))
    }

    @Test
    fun `landing exactly on a slot edge schedules the next one, never zero`() {
        // On a quarter-hour by day -> the following slot, 15 minutes out.
        assertEquals(15, minutesUntilNextChange(6, 0))
        assertEquals(15, minutesUntilNextChange(10, 30))
    }

    @Test
    fun `the card goes wordless exactly when the real sun says night`() {
        // The caller passes the moment's own night (WidgetSun), so the text
        // window is the moon's window even when dusk isn't 19:00.
        assertNull(WidgetPrompts.promptForMoment(day, 17, 30, isNight = true))
        assertTrue(WidgetPrompts.promptForMoment(day, 20, 30, isNight = false) in WidgetPrompts.WAKING_PROMPTS)
    }

    @Test
    fun `by day the next change is the next slot, or the real dusk if sooner`() {
        val berlin = java.time.ZoneId.of("Europe/Berlin")
        val at = { h: Int, m: Int ->
            java.time.ZonedDateTime.of(2026, 12, 21, h, m, 0, 0, berlin).toInstant().toEpochMilli()
        }
        // Midday: the next quarter-hour.
        assertEquals(at(12, 15), WidgetPrompts.nextChangeMillis(at(12, 7), berlin))
        // Just before a Berlin December dusk (~16:25): the flip comes first.
        val dusk = WidgetSun.nextNightFlip(at(16, 17), berlin)!!
        assertEquals(dusk, WidgetPrompts.nextChangeMillis(at(16, 17), berlin))
        assertTrue(dusk < at(16, 30))
    }

    @Test
    fun `across the night one alarm spans to the blue hour, and one to the real dawn`() {
        val berlin = java.time.ZoneId.of("Europe/Berlin")
        val night = java.time.ZonedDateTime.of(2026, 12, 21, 22, 0, 0, 0, berlin).toInstant().toEpochMilli()
        val blueHour = WidgetPrompts.nextChangeMillis(night, berlin)
        assertEquals(WidgetSky.BLUE_HOUR, WidgetSky.forMoment(WidgetSun.momentAt(blueHour, berlin)))
        val dawn = WidgetPrompts.nextChangeMillis(blueHour, berlin)
        assertFalse(WidgetSun.momentAt(dawn, berlin).isNight)
        assertTrue(WidgetSun.momentAt(dawn - 60_000L, berlin).isNight)
    }

    @Test
    fun `early in the night the next change is the end of nightfall`() {
        val berlin = java.time.ZoneId.of("Europe/Berlin")
        val dusk = java.time.ZonedDateTime.of(2026, 10, 17, 18, 45, 0, 0, berlin).toInstant().toEpochMilli()
        val next = WidgetPrompts.nextChangeMillis(dusk, berlin)
        // Still night, now the deep night sky - the dawn comes later.
        assertTrue(WidgetSun.momentAt(next, berlin).isNight)
        assertEquals(WidgetSky.NIGHT, WidgetSky.forMoment(WidgetSun.momentAt(next, berlin)))
    }

    @Test
    fun `the card never leaves one word alone on the last line`() {
        assertEquals("Feel both feet on the\u00A0floor.", WidgetPrompts.withoutOrphan("Feel both feet on the floor."))
        // Only the last gap is held, so the line still wraps everywhere else.
        assertEquals(4, WidgetPrompts.withoutOrphan("Feel both feet on the floor.").count { it == ' ' })
        // Two words or one: left as they are.
        assertEquals("Look up.", WidgetPrompts.withoutOrphan("Look up."))
        assertEquals("Breathe.", WidgetPrompts.withoutOrphan("Breathe."))
        // Display only: the held text no longer matches the allow-list, which is
        // why the tap hands over the line itself.
        val line = WidgetPrompts.WAKING_PROMPTS.first { it.count { c -> c == ' ' } >= 2 }
        assertFalse(WidgetPrompts.isWidgetSafeLine(WidgetPrompts.withoutOrphan(line)))
    }
}
