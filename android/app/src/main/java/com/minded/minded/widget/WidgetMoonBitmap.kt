package com.minded.minded.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Shader
import com.minded.minded.R
import kotlin.math.hypot
import kotlin.math.min

/**
 * Tonight's moon as a bitmap for the widget: the drawn moon
 * (ic_sun_widget_night - body and maria) with WidgetMoon's night side laid over
 * its disc and the glow moved to its lit side, so the home screen shows the same
 * moon as the app. A VectorDrawable can't carry a per-day path, so the moon is
 * rasterised once per refresh at the size it's shown; at (near) full moon there
 * is nothing to change and the caller keeps the plain vector instead.
 *
 * Nothing here is clipped: a canvas clip has no soft edge, and left specks of the
 * bright body all along the dark rim.
 */
internal object WidgetMoonBitmap {

    // The disc and the far end of its halo inside the 108-unit moon vector.
    private const val VECTOR_SIZE = 108f
    private const val DISC_RADIUS = 36f
    private const val HALO_RADIUS = 53f

    // The vector's own halo colours, at the rim and where they fade out.
    private const val HALO_RGBA = 0x52D8E5FF
    private const val HALO_END_RGBA = 0x00B2CAFF

    // Keeps a large tile's bitmap well inside the RemoteViews budget; the moon
    // is a soft object, so a mild upscale past this is invisible.
    private const val MAX_PX = 480

    fun render(context: Context, face: WidgetMoon.Face, isNightfall: Boolean, sizePx: Int): Bitmap? {
        val size = sizePx.coerceIn(1, MAX_PX)
        val moon = context.getDrawable(R.drawable.ic_sun_widget_night) ?: return null
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        moon.setBounds(0, 0, size, size)
        moon.draw(canvas)

        dropEvenHalo(canvas, size)
        layNightSide(canvas, size, face.outline, isNightfall)
        layHalo(canvas, size, face.halo)
        return bitmap
    }

    private fun paint(mode: PorterDuff.Mode) =
        Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(mode) }

    /** The full moon's glow, which the vector brings along: everything off the disc. */
    private fun dropEvenHalo(canvas: Canvas, size: Int) {
        val middle = size / 2f
        val around = Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addRect(0f, 0f, size.toFloat(), size.toFloat(), Path.Direction.CW)
            addCircle(middle, middle, DISC_RADIUS / VECTOR_SIZE * size, Path.Direction.CW)
        }
        canvas.drawPath(around, paint(PorterDuff.Mode.DST_OUT))
    }

    /** The night side, on what is there: the disc alone. */
    private fun layNightSide(
        canvas: Canvas,
        size: Int,
        outline: List<Pair<Float, Float>>,
        isNightfall: Boolean,
    ) {
        val unit = 2 * DISC_RADIUS / VECTOR_SIZE * size / 100f
        val discLeft = size / 2f - 50 * unit
        val shadow = Path().apply {
            fillType = Path.FillType.EVEN_ODD
            // Everything (well past the disc, for the blur) …
            addRect(-20 * unit, -20 * unit, 120 * unit, 120 * unit, Path.Direction.CW)
            // … except the lit lune.
            outline.forEachIndexed { i, (x, y) ->
                if (i == 0) moveTo(x * unit, y * unit) else lineTo(x * unit, y * unit)
            }
            close()
            offset(discLeft, discLeft)
        }
        val rgb = if (isNightfall) WidgetMoon.EARTHSHINE_RGB else WidgetMoon.EARTHSHINE_DEEP_RGB
        val opacity =
            if (isNightfall) WidgetMoon.EARTHSHINE_OPACITY else WidgetMoon.EARTHSHINE_DEEP_OPACITY
        fun lay(opacity: Float, blur: Float) =
            canvas.drawPath(shadow, paint(PorterDuff.Mode.SRC_ATOP).apply {
                color = rgb or (0xFF shl 24)
                alpha = (opacity * 255).toInt()
                // BlurMaskFilter takes a radius; Skia's sigma is ≈ 0.57735·r + 0.5.
                val radius = ((blur * unit - 0.5f) / 0.57735f).coerceAtLeast(0.5f)
                maskFilter = BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL)
            })
        lay(WidgetMoon.GRAZING_OPACITY, WidgetMoon.GRAZING_BLUR)
        lay(opacity, WidgetMoon.EDGE_BLUR)
    }

    /** The glow, behind the disc: full up to its own rim, then out to nothing. */
    private fun layHalo(canvas: Canvas, size: Int, halo: WidgetMoon.Halo) {
        val px = size / VECTOR_SIZE
        val unit = 2 * DISC_RADIUS / 100f
        val rim = DISC_RADIUS - halo.tuck * unit
        // As wide a fade as the full moon's, as far as the tile has room for it.
        val end = min(
            rim + HALO_RADIUS - DISC_RADIUS,
            HALO_RADIUS - hypot(halo.dx, halo.dy) * unit,
        )
        canvas.drawRect(0f, 0f, size.toFloat(), size.toFloat(), paint(PorterDuff.Mode.DST_OVER).apply {
            shader = RadialGradient(
                size / 2f + halo.dx * unit * px,
                size / 2f + halo.dy * unit * px,
                end * px,
                intArrayOf(HALO_RGBA, HALO_RGBA, HALO_END_RGBA),
                floatArrayOf(0f, rim / end, 1f),
                Shader.TileMode.CLAMP,
            )
        })
    }
}
