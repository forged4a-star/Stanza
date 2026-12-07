package app.stanza.video

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import kotlin.math.max

/** The five looks' fonts and sizes, mirroring LOOKS in src/core/video/looks.ts. */
private data class LookFont(val regular: String, val bold: String, val size: Float, val y: Float, val shadow: Boolean)
private val LOOKS = mapOf(
  "bold" to LookFont("Inter_400Regular", "Inter_600SemiBold", 72f, 0.62f, true),
  "clean" to LookFont("SpaceGrotesk_500Medium", "SpaceGrotesk_700Bold", 64f, 0.5f, true),
  "hand" to LookFont("Caveat_500Medium", "Caveat_700Bold", 84f, 0.58f, true),
  "mono" to LookFont("JetBrainsMono_400Regular", "JetBrainsMono_700Bold", 56f, 0.7f, false),
  "big" to LookFont("Lora_400Regular", "Lora_600SemiBold", 80f, 0.5f, true),
)

private const val MARGIN = 80f
private const val MIN_SHRINK = 0.6f
private const val WORD_GAP = 1.4f

private class Placed(val x: Float, val y: Float, val width: Float, val size: Float, val row: Int)

/**
 * Draws the lyrics and the flash for each frame from the plan. Layout follows
 * the same rule as layoutLine() and reflow() in looks.ts: centred rows inside
 * 80 px margins, word gap 1.4 × a space, wide words shrink to at most 60%,
 * growing words push their neighbours aside.
 */
@UnstableApi
class LyricOverlay(private val plan: Plan, fontPaths: Map<String, String>) : BitmapOverlay() {
  private val bitmap = Bitmap.createBitmap(plan.width, plan.height, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(bitmap)
  private val faces = HashMap<String, Typeface>()
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
  private val layouts: List<List<Placed>>

  init {
    for ((family, path) in fontPaths) {
      try {
        faces[family] = Typeface.createFromFile(path.removePrefix("file://"))
      } catch (_: Exception) {
        // missing font file: the system font is used for that family
      }
    }
    layouts = plan.lines.map { layoutLine(it) }
  }

  private fun face(look: LookFont, weight: Int): Typeface = faces[if (weight == 1) look.regular else look.bold] ?: Typeface.DEFAULT_BOLD

  private fun measure(text: String, size: Float, look: LookFont): Float {
    paint.typeface = face(look, 3)
    paint.textSize = size
    return paint.measureText(text)
  }

  private fun layoutLine(line: PlanLine): List<Placed> {
    val look = LOOKS[line.look] ?: LOOKS.getValue("bold")
    val usable = plan.width - MARGIN * 2
    val space = max(measure(" ", look.size, look), look.size * 0.3f) * WORD_GAP
    val sizes = FloatArray(line.words.size)
    val widths = FloatArray(line.words.size)
    line.words.forEachIndexed { i, w ->
      var size = look.size
      var width = measure(w, size, look)
      if (width > usable) {
        size = max(look.size * MIN_SHRINK, size * usable / width)
        width = minOf(usable, measure(w, size, look))
      }
      sizes[i] = size
      widths[i] = width
    }
    val rows = ArrayList<ArrayList<Int>>()
    var row = ArrayList<Int>()
    var used = 0f
    for (i in line.words.indices) {
      val add = if (row.isEmpty()) widths[i] else space + widths[i]
      if (row.isNotEmpty() && used + add > usable) {
        rows.add(row)
        row = ArrayList()
        used = 0f
      }
      used += if (row.isEmpty()) widths[i] else space + widths[i]
      row.add(i)
    }
    if (row.isNotEmpty()) rows.add(row)
    val gap = look.size * 1.25f
    val centre = look.y * plan.height
    val out = arrayOfNulls<Placed>(line.words.size)
    rows.forEachIndexed { ri, r ->
      val total = r.foldIndexed(0f) { k, n, i -> n + widths[i] + if (k > 0) space else 0f }
      var x = MARGIN + (usable - total) / 2
      val y = centre + (ri - (rows.size - 1) / 2f) * gap
      for (i in r) {
        out[i] = Placed(max(MARGIN, x), y, widths[i], sizes[i], ri)
        x += widths[i] + space
      }
    }
    return out.map { it!! }
  }

  /** Sideways shift per word so growing words do not cover their neighbours (reflow in looks.ts). */
  private fun reflow(placed: List<Placed>, scales: FloatArray): FloatArray {
    val dx = FloatArray(placed.size)
    placed.indices.groupBy { placed[it].row }.values.forEach { unsorted ->
      val idx = unsorted.sortedBy { placed[it].x }
      val first = placed[idx.first()]
      val last = placed[idx.last()]
      val centre = (first.x + last.x + last.width) / 2
      val gaps = (1 until idx.size).map { k -> placed[idx[k]].x - (placed[idx[k - 1]].x + placed[idx[k - 1]].width) }
      val widths = idx.map { placed[it].width * max(0f, scales[it]) }
      val total = widths.sum() + gaps.sum()
      var left = centre - total / 2
      idx.forEachIndexed { k, i ->
        val s = max(0f, scales[i])
        dx[i] = left - placed[i].x - placed[i].width * (1 - s) / 2
        left += widths[k] + (gaps.getOrNull(k) ?: 0f)
      }
    }
    return dx
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    bitmap.eraseColor(Color.TRANSPARENT)
    val f = (presentationTimeUs / 1_000_000.0 * plan.fps).toInt().coerceIn(0, plan.frames.size - 1)
    val frame = plan.frames[f]
    val scales = HashMap<Int, FloatArray>()
    for (w in frame.words) scales.getOrPut(w.line) { FloatArray(plan.lines[w.line].words.size) { 1f } }[w.word] = max(1f, w.scale)
    val shifts = scales.mapValues { (li, sc) -> reflow(layouts[li], sc) }
    for (w in frame.words) {
      val line = plan.lines[w.line]
      val look = LOOKS[line.look] ?: LOOKS.getValue("bold")
      val p = layouts[w.line].getOrNull(w.word) ?: continue
      val colour = try { Color.parseColor(w.colour) } catch (_: Exception) { Color.WHITE }
      paint.typeface = face(look, w.weight)
      paint.textSize = p.size
      paint.color = colour
      paint.alpha = (w.alpha.coerceIn(0f, 1f) * 255).toInt()
      when {
        w.glow > 0f -> paint.setShadowLayer(36f, 0f, 0f, colour)
        look.shadow -> paint.setShadowLayer(16f, 0f, 4f, Color.argb(140, 0, 0, 0))
        else -> paint.clearShadowLayer()
      }
      canvas.save()
      canvas.translate(p.x + p.width / 2 + w.dx + (shifts[w.line]?.get(w.word) ?: 0f), p.y + w.dy)
      canvas.rotate(w.rot)
      canvas.scale(w.scale, w.scale)
      val fm = paint.fontMetrics
      canvas.drawText(line.words[w.word], 0f, -(fm.ascent + fm.descent) / 2, paint)
      canvas.restore()
    }
    if (frame.flash > 0f) canvas.drawColor(Color.argb((frame.flash.coerceIn(0f, 1f) * 255).toInt(), 255, 255, 255))
    return bitmap
  }
}
