package com.minded.minded.overlay

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LoadingSkyTest {

    @Test
    fun `daylight blends through the WebView sky keyframes`() {
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.DAWN, LoadingSkyFrame.MORNING, 0f),
            loadingSkyBlendAt(6.0),
        )
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.DAWN, LoadingSkyFrame.MORNING, 0.5f),
            loadingSkyBlendAt(7.5),
        )
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.MORNING, LoadingSkyFrame.MIDDAY, 0.5f),
            loadingSkyBlendAt(11.0),
        )
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.MIDDAY, LoadingSkyFrame.AFTERNOON, 0.5f),
            loadingSkyBlendAt(14.75),
        )
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.AFTERNOON, LoadingSkyFrame.DUSK, 0.5f),
            loadingSkyBlendAt(17.75),
        )
    }

    @Test
    fun `night uses the dark sky at the same boundaries as the WebView`() {
        assertEquals(LoadingSkyBlend.dark(), loadingSkyBlendAt(5.999))
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.DAWN, LoadingSkyFrame.MORNING, 0f),
            loadingSkyBlendAt(6.0),
        )
        assertEquals(
            LoadingSkyBlend(LoadingSkyFrame.AFTERNOON, LoadingSkyFrame.DUSK, 0.9996f),
            loadingSkyBlendAt(18.999),
        )
        assertEquals(LoadingSkyBlend.dark(), loadingSkyBlendAt(19.0))
    }

    private val hour = 3_600_000L
    private val from = 1_800_000_000_000L

    // Two days, an hour to a step: night for the first six hours of each, then
    // the palette climbs one hour at a time from dawn.
    private val cache = (0..48).joinToString(",") { "${it % 24}.0" }.let { hours ->
        """
        {
          "from": $from,
          "to": ${from + 48 * hour},
          "nights": [[$from, ${from + 6 * hour}], [${from + 24 * hour}, ${from + 30 * hour}]],
          "hours": [$hours],
          "hoursStepMs": $hour
        }
        """.trimIndent()
    }

    @Test
    fun `the sun's own hours time the sky`() {
        assertEquals(LoadingSkyBlend.dark(), loadingSkyBlendAt(paletteHourFrom(cache, from)!!))
        assertEquals(7.0, paletteHourFrom(cache, from + 7 * hour))
        assertEquals(13.0, paletteHourFrom(cache, from + 37 * hour + hour / 3))
    }

    @Test
    fun `a day sky never falls into the dark frame`() {
        val dusk = paletteHourFrom(cache, from + 20 * hour)!!
        assertEquals(LoadingSkyFrame.DUSK, loadingSkyBlendAt(dusk).closestFrame)
    }

    @Test
    fun `an older cache is read at the same time of day, for a month`() {
        val day = 24 * hour
        assertEquals(7.0, paletteHourFrom(cache, from + 11 * day + 7 * hour))
        assertNull(paletteHourFrom(cache, from + 30 * day))
    }

    @Test
    fun `nothing to read leaves it to the clock`() {
        assertNull(paletteHourFrom(null, from))
        assertNull(paletteHourFrom("", from))
        assertNull(paletteHourFrom("{}", from))
        assertNull(paletteHourFrom(cache, from - 1))
    }
}
