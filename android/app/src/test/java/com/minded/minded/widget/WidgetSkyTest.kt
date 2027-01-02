package com.minded.minded.widget

import org.junit.Test
import kotlin.test.assertEquals

class WidgetSkyTest {

    @Test
    fun `the sky walks the day's keyframes in order`() {
        assertEquals(WidgetSky.NIGHT, WidgetSky.forHour(5)) // before the 06 day-start
        assertEquals(WidgetSky.DAWN, WidgetSky.forHour(6))
        assertEquals(WidgetSky.DAWN, WidgetSky.forHour(8))
        assertEquals(WidgetSky.MORNING, WidgetSky.forHour(9))
        assertEquals(WidgetSky.MORNING, WidgetSky.forHour(12))
        assertEquals(WidgetSky.MIDDAY, WidgetSky.forHour(13))
        assertEquals(WidgetSky.MIDDAY, WidgetSky.forHour(16))
        assertEquals(WidgetSky.AFTERNOON, WidgetSky.forHour(17))
        assertEquals(WidgetSky.DUSK, WidgetSky.forHour(18)) // last light before night
        // Moon, in step with the app - over the sunset's afterglow at first.
        assertEquals(WidgetSky.NIGHTFALL, WidgetSky.forHour(19))
        assertEquals(WidgetSky.NIGHTFALL, WidgetSky.forHour(20)) // afterglow 0.5
        assertEquals(WidgetSky.NIGHT, WidgetSky.forHour(21))
        assertEquals(WidgetSky.NIGHT, WidgetSky.forHour(0))
        assertEquals(WidgetSky.NIGHT, WidgetSky.forHour(4))
    }

    @Test
    fun `out of range hours wrap around the clock`() {
        assertEquals(WidgetSky.forHour(9), WidgetSky.forHour(33))
        assertEquals(WidgetSky.forHour(23), WidgetSky.forHour(-1))
    }

    @Test
    fun `the dark sky shows exactly when the moon does`() {
        // The near-black prompt text is only legible on the light day skies, and
        // the text window is the sun's window (WidgetPromptsTest). Tying the dark
        // sky exactly to the moon's phase closes the loop: text can never meet a
        // dark sky. Built from SunWidgetPhase's constants by construction - this
        // guards the construction.
        for (hour in 0..23) {
            assertEquals(
                SunWidgetPhase.forHour(hour) == SunWidgetPhase.NIGHT,
                WidgetSky.forHour(hour).isNight,
                "hour $hour",
            )
        }
    }

    @Test
    fun `nightfall holds while the afterglow is at or above the threshold`() {
        val edge = WidgetSky.NIGHTFALL_MIN_AFTERGLOW
        assertEquals(WidgetSky.NIGHTFALL, WidgetSky.forNight(1.0, twilight = 1.0))
        assertEquals(WidgetSky.NIGHTFALL, WidgetSky.forNight(edge, twilight = edge * edge))
        assertEquals(WidgetSky.NIGHT, WidgetSky.forNight(edge - 0.01, twilight = edge * edge))
        assertEquals(WidgetSky.NIGHT, WidgetSky.forNight(0.0, twilight = 0.0))
    }

    @Test
    fun `daylight with no sunset in it is the blue hour`() {
        val edge = WidgetSky.BLUE_HOUR_MIN_TWILIGHT
        assertEquals(WidgetSky.BLUE_HOUR, WidgetSky.forNight(0.0, twilight = 1.0))
        assertEquals(WidgetSky.BLUE_HOUR, WidgetSky.forNight(0.0, twilight = edge))
        assertEquals(WidgetSky.NIGHT, WidgetSky.forNight(0.0, twilight = edge - 0.01))
        // While the sunset is still on the horizon, it is nightfall.
        assertEquals(WidgetSky.NIGHTFALL, WidgetSky.forNight(0.5, twilight = 0.8))
    }
}
