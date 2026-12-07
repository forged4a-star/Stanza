package app.stanza.video

import org.json.JSONArray
import org.json.JSONObject

/** The render plan as written by planForNative() in src/core/video/plan.ts. */
data class WordDraw(val line: Int, val word: Int, val dx: Float, val dy: Float, val scale: Float, val alpha: Float, val rot: Float, val colour: String, val glow: Float, val weight: Int)
data class ClipFrame(val index: Int, val sourceTime: Double, val zoom: Float, val tx: Float, val ty: Float)
data class Frame(val clip: ClipFrame?, val words: List<WordDraw>, val flash: Float)
data class PlanLine(val words: List<String>, val look: String)
data class Cut(val clip: Int, val start: Double, val end: Double, val sourceStart: Double, val photoZoom: Boolean)
data class ClipInfo(val kind: String, val duration: Double)

data class Plan(
  val width: Int,
  val height: Int,
  val fps: Int,
  val duration: Double,
  val solid: String,
  val background: String,
  val frames: List<Frame>,
  val lines: List<PlanLine>,
  val cuts: List<Cut>,
  val clips: List<ClipInfo>,
  val soundStart: Double,
  val soundEnd: Double,
) {
  companion object {
    fun parse(json: String): Plan {
      val o = JSONObject(json)
      val frames = o.getJSONArray("frames").map { f ->
        val c = f.optJSONObject("clip")
        Frame(
          clip = c?.let { ClipFrame(it.getInt("index"), it.getDouble("sourceTime"), it.getDouble("zoom").toFloat(), it.getDouble("tx").toFloat(), it.getDouble("ty").toFloat()) },
          words = f.getJSONArray("words").map { w ->
            WordDraw(w.getInt("line"), w.getInt("word"), w.getDouble("dx").toFloat(), w.getDouble("dy").toFloat(), w.getDouble("scale").toFloat(), w.getDouble("alpha").toFloat(), w.getDouble("rot").toFloat(), w.getString("colour"), w.getDouble("glow").toFloat(), w.getInt("weight"))
          },
          flash = f.getDouble("flash").toFloat(),
        )
      }
      val lines = o.getJSONArray("lines").map { l -> PlanLine(l.getJSONArray("words").strings(), l.getString("look")) }
      val cuts = o.optJSONArray("cuts")?.map { c -> Cut(c.getInt("clip"), c.getDouble("start"), c.getDouble("end"), c.getDouble("sourceStart"), c.getBoolean("photoZoom")) } ?: emptyList()
      val clips = o.getJSONArray("clips").map { c -> ClipInfo(c.getString("kind"), c.optDouble("duration", 0.0)) }
      val sound = o.optJSONObject("sound")
      return Plan(
        o.getInt("width"), o.getInt("height"), o.getInt("fps"), o.getDouble("duration"), o.getString("solid"), o.getString("background"),
        frames, lines, cuts, clips, sound?.getDouble("start") ?: 0.0, sound?.getDouble("end") ?: o.getDouble("duration"),
      )
    }
  }
}

private fun <T> JSONArray.map(f: (JSONObject) -> T): List<T> = (0 until length()).map { f(getJSONObject(it)) }
private fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }
