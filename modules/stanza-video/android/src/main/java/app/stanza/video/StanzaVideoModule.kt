package app.stanza.video

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import com.google.common.collect.ImmutableList
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

/**
 * Lyric video export on Android. The JavaScript side works out the whole
 * video (src/core/video/plan.ts); this only assembles it:
 *  - a video sequence of the plan's cuts (clips trimmed, photos held), each
 *    cropped to 1080×1920 and moved by ClipMotion; or one solid-colour image
 *    for the overlay exports
 *  - an audio sequence: the chosen stretch of the sound
 *  - the lyrics and flash drawn on top by LyricOverlay
 * and encodes H.264 + AAC with the phone's hardware.
 */
@UnstableApi
class StanzaVideoModule : Module() {
  private var transformer: Transformer? = null
  private val main = Handler(Looper.getMainLooper())
  private var poll: Runnable? = null

  override fun definition() = ModuleDefinition {
    Name("StanzaVideo")
    Events("progress")

    AsyncFunction("export") { planJson: String, outPath: String, clipUris: List<String>, soundUri: String?, fontPaths: Map<String, String>, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("E_NO_CONTEXT", "The app is not ready to export", null)
        return@AsyncFunction
      }
      val plan = try {
        Plan.parse(planJson)
      } catch (e: Exception) {
        promise.reject("E_PLAN", "Could not read the video plan: ${e.message}", e)
        return@AsyncFunction
      }
      main.post {
        try {
          val out = File(outPath.removePrefix("file://"))
          out.parentFile?.mkdirs()
          if (out.exists()) out.delete()
          val composition = buildComposition(context.cacheDir, plan, clipUris, soundUri, fontPaths)
          val t = Transformer.Builder(context)
            .setVideoMimeType(MimeTypes.VIDEO_H264)
            .setAudioMimeType(MimeTypes.AUDIO_AAC)
            .addListener(object : Transformer.Listener {
              override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                stopPolling()
                transformer = null
                sendEvent("progress", mapOf("fraction" to 1.0))
                promise.resolve(out.absolutePath)
              }

              override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                stopPolling()
                transformer = null
                promise.reject("E_EXPORT", exportException.message ?: "The video could not be made", exportException)
              }
            })
            .build()
          transformer = t
          t.start(composition, out.absolutePath)
          startPolling(t)
        } catch (e: Exception) {
          stopPolling()
          transformer = null
          promise.reject("E_EXPORT", e.message ?: "The video could not be made", e)
        }
      }
    }

    Function("cancel") {
      main.post {
        stopPolling()
        transformer?.cancel()
        transformer = null
      }
    }
  }

  private fun startPolling(t: Transformer) {
    val holder = ProgressHolder()
    val r = object : Runnable {
      override fun run() {
        if (transformer !== t) return
        if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) sendEvent("progress", mapOf("fraction" to holder.progress / 100.0))
        main.postDelayed(this, 250)
      }
    }
    poll = r
    main.postDelayed(r, 250)
  }

  private fun stopPolling() {
    poll?.let { main.removeCallbacks(it) }
    poll = null
  }

  private fun solidImage(cacheDir: File, colour: String, plan: Plan): Uri {
    val c = try { Color.parseColor(colour) } catch (_: Exception) { Color.BLACK }
    val file = File(cacheDir, "stanza-solid-${colour.removePrefix("#")}.png")
    if (!file.exists()) {
      val bmp = Bitmap.createBitmap(plan.width / 4, plan.height / 4, Bitmap.Config.ARGB_8888)
      bmp.eraseColor(c)
      FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      bmp.recycle()
    }
    return Uri.fromFile(file)
  }

  private fun crop(plan: Plan) = Presentation.createForWidthAndHeight(plan.width, plan.height, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP)

  private fun buildComposition(cacheDir: File, plan: Plan, clipUris: List<String>, soundUri: String?, fontPaths: Map<String, String>): Composition {
    val totalMs = (plan.duration * 1000).toLong()
    val video = ArrayList<EditedMediaItem>()
    if (plan.background == "clips" && plan.cuts.isNotEmpty()) {
      for (cut in plan.cuts) {
        val info = plan.clips.getOrNull(cut.clip) ?: continue
        val uri = Uri.parse(clipUris.getOrNull(cut.clip) ?: continue)
        val lenMs = ((cut.end - cut.start) * 1000).toLong().coerceAtLeast(1)
        val item = if (info.kind == "photo") {
          MediaItem.Builder().setUri(uri).setImageDurationMs(lenMs).build()
        } else {
          val startMs = (cut.sourceStart * 1000).toLong()
          MediaItem.Builder()
            .setUri(uri)
            .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(startMs).setEndPositionMs(startMs + lenMs).build())
            .build()
        }
        video.add(
          EditedMediaItem.Builder(item)
            .setRemoveAudio(true)
            .setFrameRate(plan.fps)
            .setEffects(Effects(ImmutableList.of<AudioProcessor>(), ImmutableList.of<Effect>(crop(plan), ClipMotion(plan, cut))))
            .build()
        )
      }
    }
    if (video.isEmpty()) {
      // overlay exports, or no clips: one solid colour for the whole length
      val colour = if (plan.solid == "transparent") "#000000" else plan.solid
      val item = MediaItem.Builder().setUri(solidImage(cacheDir, colour, plan)).setImageDurationMs(totalMs).build()
      video.add(EditedMediaItem.Builder(item).setFrameRate(plan.fps).setEffects(Effects(ImmutableList.of<AudioProcessor>(), ImmutableList.of<Effect>(crop(plan)))).build())
    }
    val sequences = ArrayList<EditedMediaItemSequence>()
    sequences.add(EditedMediaItemSequence(video))
    if (soundUri != null) {
      val startMs = (plan.soundStart * 1000).toLong()
      val sound = MediaItem.Builder()
        .setUri(Uri.parse(soundUri))
        .setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(startMs).setEndPositionMs(startMs + totalMs).build())
        .build()
      sequences.add(EditedMediaItemSequence(listOf(EditedMediaItem.Builder(sound).setRemoveVideo(true).build())))
    }
    val overlay = LyricOverlay(plan, fontPaths)
    return Composition.Builder(sequences)
      .setEffects(Effects(ImmutableList.of<AudioProcessor>(), ImmutableList.of<Effect>(OverlayEffect(ImmutableList.of<TextureOverlay>(overlay)))))
      .build()
  }
}
