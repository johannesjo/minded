package com.minded.minded.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import androidx.annotation.DrawableRes
import androidx.compose.ui.unit.DpSize
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * The night card's sky as a bitmap: the baked one filling the card as it always
 * does, and WidgetStars over it at the card's real size, so that no star and no
 * constellation is ever stretched.
 */
internal object WidgetCardSky {

    // A bitmap this large is 2.5 MB. Glance sends one for each way up, and all of
    // a widget's must stay well inside the RemoteViews budget; on a card that
    // would need more, the sky is a little softer.
    private const val MAX_PIXELS = 640_000f

    // How a point of light falls off (the glows of nightStarField.ts).
    private val GLOW_AT = floatArrayOf(0f, 0.1f, 0.18f, 0.3f, 0.55f, 1f)
    private val GLOW_LIGHT = floatArrayOf(1f, 0.95f, 0.45f, 0.16f, 0.05f, 0f)

    fun render(
        context: Context,
        @DrawableRes sky: Int,
        size: DpSize,
        stars: List<WidgetStars.Star>,
    ): Bitmap? {
        val drawable = context.getDrawable(sky) ?: return null
        val (width, height) = size.width.value to size.height.value
        val density = min(
            context.resources.displayMetrics.density,
            sqrt(MAX_PIXELS / (width * height)),
        )
        val bitmap = Bitmap.createBitmap(
            (width * density).roundToInt().coerceAtLeast(1),
            (height * density).roundToInt().coerceAtLeast(1),
            Bitmap.Config.ARGB_8888,
        )
        val canvas = Canvas(bitmap)
        drawable.setBounds(0, 0, bitmap.width, bitmap.height)
        drawable.draw(canvas)
        canvas.scale(density, density)
        for (star in stars) canvas.drawCircle(star.x, star.y, star.radius, paintFor(star))
        return bitmap
    }

    private fun paintFor(star: WidgetStars.Star) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = star.rgb or (0xFF shl 24)
        if (star.isGlow) {
            val colors = IntArray(GLOW_AT.size) { i ->
                star.rgb or ((GLOW_LIGHT[i] * 255).roundToInt() shl 24)
            }
            shader = RadialGradient(
                star.x, star.y, star.radius, colors, GLOW_AT, Shader.TileMode.CLAMP,
            )
        }
        alpha = (star.opacity * 255).roundToInt()
    }
}
