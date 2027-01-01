package com.minded.minded.widget

import org.junit.Test
import kotlin.math.hypot
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class WidgetMoonTest {

    private data class MoonFixture(val epochMillis: Long, val cycle: Double, val illumination: Double, val isWaxing: Boolean)

    // Expected values from the app's own lunarPhase.moonPhaseAt - one moon, the
    // same phase on the home screen as in the app. widgetSolarMirror.test.ts
    // re-derives every row from the TS on each jest run.
    private val fixtures = listOf(
        MoonFixture(1792188000000L, 0.187332, 0.308172, true),
        MoonFixture(1767594600000L, 0.548316, 0.977137, false),
        MoonFixture(1782073800000L, 0.223222, 0.416272, true),
        MoonFixture(1797870600000L, 0.414543, 0.929638, true),
    )

    @Test
    fun `matches the app's moon phase`() {
        for (f in fixtures) {
            val phase = WidgetMoon.phaseAt(f.epochMillis)
            assertEquals(f.cycle, phase.cycle, 1e-5, "cycle @ ${f.epochMillis}")
            assertEquals(f.illumination, phase.illumination, 1e-5, "lit @ ${f.epochMillis}")
            assertEquals(f.isWaxing, phase.isWaxing)
        }
    }

    @Test
    fun `a full moon has no night side to draw`() {
        assertNull(WidgetMoon.luneOutline(WidgetMoon.Phase(0.5, 1.0, false), false))
    }

    @Test
    fun `a waxing crescent is lit on the right in the north, on the left in the south`() {
        val crescent = WidgetMoon.Phase(0.15, (1 - kotlin.math.cos(2 * Math.PI * 0.15)) / 2, true)
        val north = assertNotNull(WidgetMoon.luneOutline(crescent, false))
        val south = assertNotNull(WidgetMoon.luneOutline(crescent, true))
        assertTrue(north.map { it.first }.average() > 50, "north: lune on the right")
        assertTrue(south.map { it.first }.average() < 50, "south: lune on the left")
        // The light leans down toward the sun below the horizon, on both sides.
        assertTrue(north.map { it.second }.average() > 50, "north: light sits low")
        assertTrue(south.map { it.second }.average() > 50, "south: light sits low")
        // Mirror images of each other.
        north.zip(south).forEach { (n, s) ->
            assertEquals(100f, n.first + s.first, 1e-3f)
            assertEquals(n.second, s.second, 1e-3f)
        }
    }

    private fun phaseOf(cycle: Double) =
        WidgetMoon.Phase(cycle, (1 - kotlin.math.cos(2 * Math.PI * cycle)) / 2, cycle < 0.5)

    @Test
    fun `a crescent glows along its lit edge and its dark limb casts nothing`() {
        for (cycle in listOf(0.08, 0.12, 0.18)) {
            val halo = WidgetMoon.haloFor(phaseOf(cycle), false)
            val lean = hypot(halo.dx, halo.dy)
            assertTrue(halo.dx > 0 && halo.dy > 0, "leans to the light, and down")
            // The glow's own rim, from the disc's: out on the lit side, far behind on the dark.
            assertTrue(lean - halo.tuck > 0, "lit edge @ $cycle")
            assertTrue(-lean - halo.tuck < -22, "dark limb @ $cycle")
            assertEquals(-halo.dx, WidgetMoon.haloFor(phaseOf(cycle), true).dx, 1e-4f)
            assertEquals(-halo.dx, WidgetMoon.haloFor(phaseOf(1 - cycle), false).dx, 1e-4f)
        }
    }

    @Test
    fun `full and new moon glow evenly`() {
        for (cycle in listOf(0.0, 0.5)) {
            val halo = WidgetMoon.haloFor(phaseOf(cycle), false)
            assertEquals(0f, hypot(halo.dx, halo.dy), 1e-4f)
            assertTrue(halo.tuck < 3)
        }
        assertNull(WidgetMoon.faceFor(phaseOf(0.5), false))
        assertNotNull(WidgetMoon.faceFor(phaseOf(0.0), false))
    }

    @Test
    fun `the outline runs pole to pole along the limb, then back up the terminator`() {
        val gibbous = WidgetMoon.Phase(0.35, (1 - kotlin.math.cos(2 * Math.PI * 0.35)) / 2, true)
        val points = assertNotNull(WidgetMoon.luneOutline(gibbous, false))
        val (top, bottom) = points.first() to points[points.size / 2 - 1]
        // The poles are opposite points of the rim, leaning with the disc.
        assertEquals(50f, hypot(top.first - 50f, top.second - 50f), 1e-3f)
        assertEquals(100f, top.first + bottom.first, 1e-3f)
        assertEquals(100f, top.second + bottom.second, 1e-3f)
        assertTrue(top.first > 50f && top.second < 50f, "the top pole leans toward the light")
        // A gibbous terminator bulges away from the lit side (into the left half).
        assertTrue(points[points.size * 3 / 4].first < 50f)
    }
}
