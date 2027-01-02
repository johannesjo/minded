package com.minded.minded.widget

import org.junit.Test
import java.time.LocalDateTime
import kotlin.math.hypot
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WidgetStarsTest {

    private data class Card(val width: Double, val height: Double, val moonRadius: Double)

    /** The smallest card, a usual 3×2, a flat one, a square and a tall one. */
    private val cards = listOf(
        Card(170.0, 140.0, 29.0),
        Card(260.0, 200.0, 41.3),
        Card(338.0, 158.0, 18.0),
        Card(250.0, 250.0, 51.7),
        Card(340.0, 400.0, 70.3),
    )

    private fun figure(month: Int, isSouth: Boolean = false) =
        WidgetStars.figureFor(LocalDateTime.of(2027, month, 15, 22, 0), isSouth)

    private val figures =
        listOf(1, 5, 8, 10).map { figure(it) } + listOf(1, 6).map { figure(it, isSouth = true) }

    private fun Card.stars(figure: WidgetStars.Figure, sky: WidgetSky = WidgetSky.NIGHT) =
        WidgetStars.starsFor(width, height, moonRadius, figure, sky)

    @Test
    fun `the constellation stands whole in the card, clear of the moon`() {
        for (card in cards) for (figure in figures) {
            val drawn = card.stars(figure).take(figure.stars.size)
            assertEquals(figure.stars.map { it.rgb }, drawn.map { it.rgb })
            for (star in drawn) {
                assertTrue(star.x in 14f..(card.width - 14).toFloat(), "$card ${star.x}")
                assertTrue(star.y in 14f..(card.height * 0.75).toFloat(), "$card ${star.y}")
                val fromMoon = hypot(star.x - card.width / 2, star.y - card.height / 2)
                assertTrue(fromMoon > card.moonRadius * 1.35, "$card $fromMoon")
            }
        }
    }

    @Test
    fun `it is never stretched`() {
        for (card in cards) for (figure in figures) {
            val drawn = card.stars(figure)
            val scales = (1 until figure.stars.size).map { i ->
                val apart = hypot(
                    figure.stars[i].x - figure.stars[0].x,
                    figure.stars[i].y - figure.stars[0].y,
                )
                hypot(drawn[i].x - drawn[0].x, drawn[i].y - drawn[0].y) / apart
            }
            assertEquals(scales.min(), scales.max(), 0.02)
        }
    }

    @Test
    fun `the sky stands still, and only its first stars are out beside the day`() {
        for (card in cards) {
            val night = card.stars(figures[0])
            assertEquals(night, card.stars(figures[0]))
            val nightfall = card.stars(figures[0], WidgetSky.NIGHTFALL)
            assertTrue(nightfall.size < night.size * 0.7)
            val blueHour = card.stars(figures[0], WidgetSky.BLUE_HOUR)
            assertTrue(blueHour.size < nightfall.size)
            val places = night.map { it.x to it.y }.toSet()
            assertTrue((nightfall + blueHour).all { (it.x to it.y) in places })
            // Left to the moon and the horizon: the lower quarter of the card.
            assertTrue(night.all { it.y < card.height * 0.75 })
        }
    }

    @Test
    fun `one figure lasts from dusk to dawn`() {
        fun starsAt(month: Int, day: Int, hour: Int) = WidgetStars
            .figureFor(LocalDateTime.of(2027, month, day, hour, 0), false)
            .stars.map { it.x to it.y }
        assertEquals(starsAt(3, 31, 22), starsAt(4, 1, 5))
        assertTrue(starsAt(3, 31, 22) != starsAt(4, 1, 22))
    }
}
