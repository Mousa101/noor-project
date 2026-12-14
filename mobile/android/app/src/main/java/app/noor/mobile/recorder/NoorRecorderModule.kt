package app.noor.mobile.recorder

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import android.view.WindowManager
import androidx.core.content.ContextCompat
import app.noor.mobile.specs.NativeNoorRecorderSpec
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.File
import java.io.IOException

/**
 * Tasmee' self-review (screen 37, ADR-046): the user's own recording of one ayah, recorded and played back. One file
 * per ayah in the app's private files, left out of backups; nothing is uploaded. A recording is written beside the old
 * one and replaces it only when it is complete.
 */
class NoorRecorderModule(context: ReactApplicationContext) : NativeNoorRecorderSpec(context) {

  private val dir: File by lazy { File(reactApplicationContext.noBackupFilesDir, "tasmee").apply { mkdirs() } }
  private val audio: AudioManager by lazy { reactApplicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager }

  private var recorder: MediaRecorder? = null
  private var recordingId = 0
  private var startedAt = 0L

  private var player: MediaPlayer? = null
  private var playing: Promise? = null

  private fun fileOf(verseId: Int) = File(dir, "ayah-$verseId.m4a")
  private fun partOf(verseId: Int) = File(dir, "ayah-$verseId.part")

  // --- Recording --------------------------------------------------------------------------------------------

  @Synchronized
  override fun startRecording(verseId: Double, promise: Promise) {
    if (ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      promise.reject("permission", "RECORD_AUDIO is not granted")
      return
    }
    endPlayback(false)
    discard()
    val id = verseId.toInt()
    val created = newRecorder()
    try {
      created.setAudioSource(MediaRecorder.AudioSource.MIC)
      created.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
      created.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
      created.setAudioChannels(1)
      created.setAudioSamplingRate(44_100)
      created.setAudioEncodingBitRate(64_000)
      created.setOutputFile(partOf(id).absolutePath)
      created.prepare()
      takeFocus()
      created.start()
    } catch (e: Exception) { // the microphone may be busy (a call), or the disk full
      created.release()
      partOf(id).delete()
      dropFocus()
      promise.reject("unavailable", e.message, e)
      return
    }
    recorder = created
    recordingId = id
    startedAt = SystemClock.elapsedRealtime()
    keepScreenOn(true)
    promise.resolve(null)
  }

  /** Resolves with the length in milliseconds. */
  @Synchronized
  override fun stopRecording(promise: Promise) {
    val active = recorder
    if (active == null) {
      promise.reject("empty", "Nothing is being recorded")
      return
    }
    val length = SystemClock.elapsedRealtime() - startedAt
    val part = partOf(recordingId)
    val target = fileOf(recordingId)
    val complete = end(active)
    if (!complete || length < MIN_MS) {
      part.delete()
      promise.reject("empty", "The recording is too short")
      return
    }
    // On Android a rename replaces the earlier file in one step.
    if (!part.renameTo(target)) {
      part.delete()
      promise.reject("unavailable", "Could not keep the recording")
      return
    }
    promise.resolve(length.toDouble())
  }

  @Synchronized
  override fun cancelRecording() = discard()

  private fun discard() {
    recorder?.let {
      end(it)
      partOf(recordingId).delete()
    }
  }

  /** False when nothing usable was written (stopped at once). */
  private fun end(active: MediaRecorder): Boolean {
    val complete = try {
      active.stop()
      true
    } catch (_: RuntimeException) {
      false
    }
    active.release()
    recorder = null
    keepScreenOn(false)
    dropFocus()
    return complete
  }

  @Suppress("DEPRECATION")
  private fun newRecorder(): MediaRecorder =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(reactApplicationContext) else MediaRecorder()

  /** The user is reciting, not touching: without this the screen goes off in the middle of a long ayah. */
  private fun keepScreenOn(on: Boolean) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  // --- Playback ---------------------------------------------------------------------------------------------

  /** Resolves true when the recording was heard to its end, false when it was stopped. */
  @Synchronized
  override fun play(verseId: Double, promise: Promise) {
    endPlayback(false)
    val created = MediaPlayer()
    try {
      created.setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
      )
      created.setDataSource(fileOf(verseId.toInt()).absolutePath)
      created.prepare()
    } catch (e: IOException) {
      created.release()
      promise.reject("missing", e.message, e)
      return
    }
    created.setOnCompletionListener { if (player === it) endPlayback(true) }
    created.setOnErrorListener { failed, _, _ ->
      if (player === failed) endPlayback(false)
      true
    }
    player = created
    playing = promise
    takeFocus()
    created.start()
  }

  override fun stopPlayback() = endPlayback(false)

  @Synchronized
  private fun endPlayback(finished: Boolean) {
    val active = player ?: return
    player = null
    active.release()
    dropFocus()
    playing?.resolve(finished)
    playing = null
  }

  // Other apps' music pauses while the user records or listens, and goes on afterwards.
  @Suppress("DEPRECATION")
  private fun takeFocus() {
    audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
  }

  @Suppress("DEPRECATION")
  private fun dropFocus() {
    audio.abandonAudioFocus(null)
  }

  // --- Files ------------------------------------------------------------------------------------------------

  @Synchronized
  override fun deleteAll() {
    endPlayback(false)
    discard()
    dir.listFiles()?.forEach { it.delete() }
  }

  @Synchronized
  override fun invalidate() {
    endPlayback(false)
    discard()
    super.invalidate()
  }

  companion object {
    /** Shorter than this is a slip of the finger. */
    private const val MIN_MS = 500L
  }
}
