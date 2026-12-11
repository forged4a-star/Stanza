package app.stanza.video

import android.graphics.Matrix
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation

/**
 * Zoom (photo drift, punches) and shake for one cut, read from the plan's
 * frames. Media3 hands each item's frames in order; the first timestamp seen
 * is the cut's start, whatever base Media3 uses for it.
 */
@UnstableApi
class ClipMotion(private val plan: Plan, private val cut: Cut) : MatrixTransformation {
  private var firstUs = Long.MIN_VALUE

  override fun getMatrix(presentationTimeUs: Long): Matrix {
    if (firstUs == Long.MIN_VALUE) firstUs = presentationTimeUs
    val t = cut.start + (presentationTimeUs - firstUs) / 1_000_000.0
    val f = (t * plan.fps).toInt().coerceIn(0, plan.frames.size - 1)
    val c = plan.frames[f].clip
    val m = Matrix()
    if (c != null) {
      m.postScale(c.zoom, c.zoom)
      // pixels to normalised device coordinates (-1..1, y up)
      m.postTranslate(c.tx / plan.width * 2f, -c.ty / plan.height * 2f)
    }
    return m
  }
}
