package com.minded.minded.widget

import java.time.LocalDateTime
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * The stars of the night card: the app's night sky (nightStarField.ts) at a
 * card's size, with the same constellation of the season standing in it.
 *
 * A card has a shape of its own, so its sky does too: the scattered stars follow
 * the app's laws of brightness and place but are not the same ones, and the
 * figure takes an upper corner, as large as the moon in the middle leaves room
 * for. It is never stretched - which is why none of this is in the baked sky.
 *
 * Pure logic, free of Android references; WidgetCardSky draws it.
 */
object WidgetStars {

    /** One star, in dp. A glowing one falls off to nothing at [radius]. */
    data class Star(
        val x: Float,
        val y: Float,
        val radius: Float,
        val opacity: Float,
        val rgb: Int,
        val isGlow: Boolean,
    )

    /** How far the stars are out on the dark faces (the app's starDepth). */
    private const val NIGHT_DEPTH = 1.0
    private const val NIGHTFALL_DEPTH = 0.4
    private const val BLUE_HOUR_DEPTH = 0.2

    // The app's constellations (sky/widgetConstellations.ts, which says how to
    // read these; widgetSolarMirror.test.ts pins them).
    private val FIGURES = listOf(
        "7 3.88,8.28,9.02,ffffff -6.33,-7.50,7.58,ffdcb8 1.22,-6.38,4.48,cfdeff " +
            "-1.56,1.20,4.36,cfdeff -2.69,1.94,4.07,cfdeff -0.50,0.30,3.42,cfdeff " +
            "-4.45,9.79,3.69,cfdeff -1.37,5.93,2.66,cfdeff -1.32,5.22,1.58,ffffff " +
            "1.38,2.40,2.03,cfdeff -1.29,-10.03,1.87,cfdeff 10.14,-7.10,2.19,fff1dc " +
            "9.80,-5.70,1.74,cfdeff 9.01,-2.47,1.72,cfdeff 9.95,-9.11,1.28,ffffff",
        "8.5 9.51,-7.26,5.39,ffdcb8 11.35,-2.09,4.12,ffffff 4.47,2.07,3.99,ffffff " +
            "1.17,-1.05,2.68,ffffff -4.20,-0.19,5.44,ffffff -8.61,0.14,4.32,ffffff " +
            "-8.78,0.04,1.94,ffffff -13.74,4.79,5.22,cfdeff",
        "7 14.04,-2.65,11.05,ffffff 10.44,4.21,2.52,ffffff 12.25,3.29,2.29,ffffff " +
            "12.67,-1.17,1.55,ffffff 10.79,-0.16,1.55,ffdcb8 -9.55,-8.63,6.30,ffffff " +
            "-6.55,-3.08,4.07,fff1dc -12.22,2.66,3.61,ffdcb8 0.53,-7.68,2.99,ffffff " +
            "-1.70,2.40,1.87,ffdcb8 3.87,9.56,2.71,ffdcb8",
        "12 6.50,0.23,4.52,ffffff 2.69,3.37,4.61,ffdcb8 0.40,-0.72,4.12,cfdeff " +
            "-3.20,-0.40,3.74,ffffff -6.03,-4.32,2.71,cfdeff 1.45,2.15,2.64,fff1dc " +
            "3.07,-3.09,1.89,ffffff",
        "7 -3.88,-8.28,9.02,ffffff 6.33,7.50,7.58,ffdcb8 -1.22,6.38,4.48,cfdeff " +
            "1.56,-1.20,4.36,cfdeff 2.69,-1.94,4.07,cfdeff 0.50,-0.30,3.42,cfdeff " +
            "4.45,-9.79,3.69,cfdeff 1.37,-5.93,2.66,cfdeff 1.32,-5.22,1.58,ffffff " +
            "-1.38,-2.40,2.03,cfdeff 1.29,10.03,1.87,cfdeff -10.14,7.10,2.19,fff1dc " +
            "-9.80,5.70,1.74,cfdeff -9.01,2.47,1.72,cfdeff -9.95,9.11,1.28,ffffff",
        "11 6.48,3.33,5.96,cfdeff 4.58,-0.50,4.78,cfdeff 7.18,-2.69,4.01,ffdcb8 " +
            "8.91,-0.60,2.34,cfdeff 7.71,0.82,1.63,ffdcb8 -9.16,1.67,9.63,fff1dc " +
            "-4.92,0.24,6.42,cfdeff",
    )
    private const val MONTHS = "000111222330444555555544"

    // nightStarField.ts
    private const val AREA_PER_STAR = 235.0
    private const val HORIZON = 0.74
    private const val THINNING = 0.42
    private const val GLOW_FROM = 3.2
    private const val STAR_FADE_SPAN = 0.2
    private const val SCATTERED_FROM = 2.0
    private const val SCATTERED_SHARE = 0.25
    private const val BESIDE_FIGURE = 1.3
    private const val FIGURE_BERTH = 30.0
    private const val STAR_TINT = 0xE6EDFF
    private const val SEED = 29

    /** Between the figure and the card's edge, dp. */
    private const val MARGIN = 16.0

    /** The moon's berth: past the brightest of its halo, and never a close call. */
    private const val MOON_BERTH_RADII = 1.4
    private const val MOON_BERTH_MIN = 40.0

    class FigureStar(val x: Double, val y: Double, val brightness: Double, val rgb: Int)

    /** A constellation: its stars in degrees from its middle, and the app's dp per degree. */
    class Figure(val scale: Double, val stars: List<FigureStar>)

    /**
     * What stands in the sky at a local time. One figure from dusk to dawn: the
     * small hours still belong to the evening the night began in.
     */
    fun figureFor(now: LocalDateTime, isSouthernHemisphere: Boolean): Figure {
        val month = now.minusHours(12).monthValue
        val index = MONTHS[month - 1 + if (isSouthernHemisphere) 12 else 0].digitToInt()
        val parts = FIGURES[index].split(" ")
        return Figure(
            parts[0].toDouble(),
            parts.drop(1).map { star ->
                val (x, y, brightness, rgb) = star.split(",")
                FigureStar(x.toDouble(), y.toDouble(), brightness.toDouble(), rgb.toInt(16))
            },
        )
    }

    private class Placed(val scale: Double, val stars: List<FigureStar>)

    /** The figure in an upper corner, at the largest scale that clears the moon. */
    private fun place(figure: Figure, width: Double, height: Double, moonBerth: Double): Placed {
        val left = figure.stars.minOf { it.x }
        val right = figure.stars.maxOf { it.x }
        val top = figure.stars.minOf { it.y }
        val bottom = figure.stars.maxOf { it.y }
        var scale = figure.scale * 1.15
        while (true) {
            for (isRight in listOf(true, false)) {
                val x0 = if (isRight) width - MARGIN - right * scale else MARGIN - left * scale
                val y0 = MARGIN - top * scale
                val stars = figure.stars.map {
                    FigureStar(x0 + it.x * scale, y0 + it.y * scale, it.brightness, it.rgb)
                }
                val isClear = stars.all {
                    it.x in MARGIN - 1..width - MARGIN + 1 &&
                        hypot(it.x - width / 2, it.y - height / 2) >= moonBerth
                } && y0 + bottom * scale <= height * HORIZON
                if (isClear || scale < 1) return Placed(scale, stars)
            }
            scale *= 0.96
        }
    }

    /** mulberry32, the app's own. */
    private class Scatter(private var seed: Int) {
        fun next(): Double {
            seed += 0x6d2b79f5
            var t = (seed xor (seed ushr 15)) * (1 or seed)
            t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
            return (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
        }
    }

    private fun smooth(v: Double): Double = v.coerceIn(0.0, 1.0).let { it * it * (3 - 2 * it) }

    private fun visibilityAt(rank: Double, depth: Double): Double =
        ((depth - rank * (1 - STAR_FADE_SPAN)) / STAR_FADE_SPAN).coerceIn(0.0, 1.0)

    /**
     * The stars of a card [width] × [height] dp with a moon of [moonRadius] in its
     * middle.
     */
    fun starsFor(
        width: Double,
        height: Double,
        moonRadius: Double,
        figure: Figure,
        sky: WidgetSky,
    ): List<Star> {
        val depth = when (sky) {
            WidgetSky.NIGHTFALL -> NIGHTFALL_DEPTH
            WidgetSky.BLUE_HOUR -> BLUE_HOUR_DEPTH
            else -> NIGHT_DEPTH
        }
        val moonBerth = max(moonRadius * MOON_BERTH_RADII, MOON_BERTH_MIN)
        val placed = place(figure, width, height, moonBerth)
        // A small figure has finer stars, or its glows would run together.
        val fineness = (placed.scale / figure.scale).coerceIn(0.55, 1.0)
        val stars = mutableListOf<Star>()
        for (star in placed.stars) {
            val rank = star.brightness.pow(-2.5) / 3.6
            stars.add(star, visibilityAt(rank, depth), fineness)
        }

        val random = Scatter(SEED)
        val perRest = width * height * HORIZON / AREA_PER_STAR
        for (i in 0 until perRest.roundToInt()) {
            val rank = (i + placed.stars.size + 0.5) / perRest
            val law = (3.6 * rank).pow(-0.4)
            val brightness =
                min(law, SCATTERED_FROM) + SCATTERED_SHARE * (law - SCATTERED_FROM).coerceAtLeast(0.0)
            var x: Double
            var y: Double
            do {
                x = random.next() * width
                y = random.next() * HORIZON
                val isBeside = brightness > BESIDE_FIGURE && (
                    hypot(x - width / 2, y * height - height / 2) < moonBerth ||
                        placed.stars.any { hypot(it.x - x, it.y - y * height) < FIGURE_BERTH * fineness }
                    )
                val isThere = random.next() < smooth((HORIZON - y) / (HORIZON - THINNING))
            } while (isBeside || !isThere)
            stars.add(
                FigureStar(x, y * height, brightness, STAR_TINT),
                visibilityAt(rank, depth),
                1.0,
            )
        }
        return stars
    }

    /** A star as the app draws one of its brightness (nightStarsLayerAt). */
    private fun MutableList<Star>.add(star: FigureStar, visibility: Double, fineness: Double) {
        val b = star.brightness
        val isGlow = b >= GLOW_FROM
        val radius =
            if (isGlow) min(9.0, 2.4 + 0.75 * b) * fineness else min(1.6, 0.7 + 0.35 * (b - 0.65)) / 2
        val opacity = visibility * if (isGlow) min(1.0, 0.45 + 0.1 * b) else min(1.0, 0.4 * b.pow(1.3))
        if (opacity < 0.02) return
        add(
            Star(
                star.x.toFloat(), star.y.toFloat(), radius.toFloat(), opacity.toFloat(),
                star.rgb, isGlow,
            ),
        )
    }
}
