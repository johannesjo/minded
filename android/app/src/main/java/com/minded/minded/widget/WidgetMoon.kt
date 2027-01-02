package com.minded.minded.widget

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin

/**
 * The moon's phase for the widget - the port of the app's lunarPhase.ts and
 * moonShadow.ts. In the app the night companion is tonight's moon, a crescent or
 * a gibbous with its dark side veiled by earthshine; a widget that always drew a
 * full moon would be a second, different moon on the home screen. There is only
 * ever one.
 *
 * The phase is the mean synodic month from a known new moon (the date alone).
 * The night side is drawn the app's way: everything on the dark side of the
 * terminator - a half-ellipse |cos(phase)| wide - in a dim cool earthshine, its
 * edge soft and the light beside it grazing. [luneOutline] gives the lit lune's
 * outline (in disc units, 0..100 across the disc's box) for both platforms'
 * renderers to subtract from the disc; the shadow is everything else.
 *
 * Pure logic, free of Android/R references so it can be unit-tested on the JVM.
 * widgetSolarMirror.test.ts pins the constants to the TS sources.
 */
object WidgetMoon {

    const val SYNODIC_MONTH_DAYS = 29.530588853

    /** The new moon of 2000-01-06 18:14 UTC - lunarPhase.ts's reference epoch. */
    private const val REFERENCE_NEW_MOON_MS = 947_182_440_000L
    private const val DAY_MS = 86_400_000.0

    /** The earthshine: how much of the night side it veils, and in which colour. */
    const val EARTHSHINE_OPACITY = 0.94f

    // The widgets' own, not the app's: the moon stands in the middle of a card,
    // where the sky is darker than at its place in the app. Much lighter than its
    // sky, a dark side reads as a coin.
    private const val TWILIGHT_EARTHSHINE = 0x1C3160
    private const val NIGHT_EARTHSHINE = 0x081536

    /** The dark side's colour on [sky]; out on a wallpaper, a full night's. */
    fun earthshineOn(sky: WidgetSky): Int =
        if (sky == WidgetSky.NIGHT) NIGHT_EARTHSHINE else TWILIGHT_EARTHSHINE

    /**
     * The night side is laid down twice: its edge, and a wide, faint one over the
     * lit side, where the sun only grazes the ground. The softness of each is a
     * gaussian's σ, in disc units (of 100).
     */
    const val EDGE_BLUR = 1.5f
    const val GRAZING_BLUR = 8f
    const val GRAZING_OPACITY = 0.55f

    /** How far past the lit limb the light may reach before the blur, at most. */
    private const val LIMB_MARGIN = 20.0

    /**
     * How far the moon leans, in degrees (moonShadow.ts TILT_DEGREES): the lit
     * side tips down toward the sun below the horizon, on whichever side it is.
     */
    private const val TILT_DEGREES = 22.0

    /** Above this lit fraction the shadow is a hairline: draw a plain full moon. */
    private const val FULL_MOON_ILLUMINATION = 0.99

    /** The halo's lean and tuck (moonShadow.ts), px on the app's 80px disc. */
    private const val HALO_LEAN = 15.0
    private const val HALO_TUCK = 13.0
    private const val HALO_SLIVER = 0.05
    private const val NEW_MOON_TUCK = 0.15
    private const val APP_DISC_PX = 80.0

    /** Points per half-ellipse of the outline - far finer than any widget disc shows. */
    private const val SEGMENTS = 32

    data class Phase(val cycle: Double, val illumination: Double, val isWaxing: Boolean)

    /**
     * Where the moon's glow stands, in disc units: how far its centre leans out
     * from the disc's, and how far its edge draws in behind the disc's rim.
     */
    data class Halo(val dx: Float, val dy: Float, val tuck: Float)

    /** What sets tonight's moon apart from the full one the vector draws. */
    class Face(val outline: List<Pair<Float, Float>>, val halo: Halo)

    /** Null at (near) full moon: the plain vector is that moon. */
    fun faceFor(phase: Phase, isSouthernHemisphere: Boolean): Face? =
        luneOutline(phase, isSouthernHemisphere)?.let { Face(it, haloFor(phase, isSouthernHemisphere)) }

    /**
     * The glow leans to the lit side and, the thinner the moon, draws in behind
     * the disc: a crescent shines along its edge, its dark limb casts nothing
     * (moonShadow.ts moonHaloLeanFor).
     */
    fun haloFor(phase: Phase, isSouthernHemisphere: Boolean): Halo {
        val dark = (1 - phase.illumination).coerceAtLeast(0.0)
        val sliver = (phase.illumination / HALO_SLIVER).coerceAtMost(1.0)
        val lean = HALO_LEAN * sliver * dark.pow(0.6)
        val tuck = HALO_TUCK * (NEW_MOON_TUCK + (1 - NEW_MOON_TUCK) * sliver) * dark
        val side = if (phase.isWaxing == isSouthernHemisphere) -1 else 1
        val unit = 100 / APP_DISC_PX
        return Halo(
            dx = (side * lean * cos(TILT_DEGREES * PI / 180) * unit).toFloat(),
            dy = (lean * sin(TILT_DEGREES * PI / 180) * unit).toFloat(),
            tuck = (tuck * unit).toFloat(),
        )
    }

    fun phaseAt(epochMillis: Long): Phase {
        val days = (epochMillis - REFERENCE_NEW_MOON_MS) / DAY_MS
        val age = days.mod(SYNODIC_MONTH_DAYS)
        val cycle = age / SYNODIC_MONTH_DAYS
        return Phase(
            cycle = cycle,
            illumination = (1 - cos(2 * PI * cycle)) / 2,
            isWaxing = cycle < 0.5,
        )
    }

    /**
     * The lit lune's outline as (x, y) points in disc units (0..100 across the
     * disc's bounding box, y down): out along the limb from the top pole to the
     * bottom one, then back up the terminator. Null at (near) full moon, where
     * there is no night side to draw. Lit on the right while waxing in the north,
     * mirrored for the other three cases (the southern sky waxes from the left).
     *
     * The limb runs a little past the disc's edge (moonShadow.ts LIMB_MARGIN,
     * shrinking with the crescent) so the blur doesn't drag earthshine in over
     * the lit rim - the disc clip hides the overhang.
     */
    fun luneOutline(phase: Phase, isSouthernHemisphere: Boolean): List<Pair<Float, Float>>? {
        if (phase.illumination >= FULL_MOON_ILLUMINATION) return null
        val c = cos(2 * PI * phase.cycle) // 1 new … -1 full
        val rx = 50 * abs(c)
        // A crescent's terminator bulges into the lit half (right), a gibbous
        // one away from it (left).
        val bulge = if (c > 0) 1 else -1
        val litWidth = 50 * (1 - c)
        val rLimb = 50 + minOf(LIMB_MARGIN, 2 * litWidth)
        val mirror = phase.isWaxing == isSouthernHemisphere

        val points = ArrayList<Pair<Float, Float>>(2 * SEGMENTS + 2)
        val tiltCos = cos(TILT_DEGREES * PI / 180)
        val tiltSin = sin(TILT_DEGREES * PI / 180)
        fun add(x: Double, y: Double) {
            // Lean about the disc's centre first, then mirror - so the light
            // tips down on both sides.
            val leanX = 50 + (x - 50) * tiltCos - (y - 50) * tiltSin
            val leanY = 50 + (x - 50) * tiltSin + (y - 50) * tiltCos
            val px = if (mirror) 100 - leanX else leanX
            points.add(px.toFloat() to leanY.toFloat())
        }
        // The limb: top pole → right → bottom pole.
        for (i in 0..SEGMENTS) {
            val t = -PI / 2 + PI * i / SEGMENTS
            add(50 + rLimb * cos(t), 50 + 50 * sin(t))
        }
        // The terminator: bottom pole → back up to the top.
        for (i in 0..SEGMENTS) {
            val t = PI / 2 - PI * i / SEGMENTS
            add(50 + bulge * rx * cos(t), 50 + 50 * sin(t))
        }
        return points
    }
}
