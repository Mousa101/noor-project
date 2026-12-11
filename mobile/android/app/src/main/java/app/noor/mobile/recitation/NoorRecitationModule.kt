package app.noor.mobile.recitation

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Base64
import androidx.core.content.ContextCompat
import app.noor.mobile.specs.NativeNoorRecitationSpec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.sqrt

/**
 * Tasmee' voice reveal (ADR-040): the microphone as 16 kHz mono PCM for the on-device recogniser, and the model
 * file (download with resume, SHA-256 check). Audio stays in memory and on the device; nothing is uploaded.
 */
class NoorRecitationModule(context: ReactApplicationContext) : NativeNoorRecitationSpec(context) {

  private val modelDir: File by lazy { File(reactApplicationContext.filesDir, "models").apply { mkdirs() } }

  private val downloadCancelled = AtomicBoolean(false)
  @Volatile private var downloading = false

  @Volatile private var capturing = false
  private var recorder: AudioRecord? = null
  private var captureThread: Thread? = null

  // --- Model file -------------------------------------------------------------------------------------------

  override fun modelPath(fileName: String): String = File(modelDir, safeName(fileName)).absolutePath

  override fun modelReady(fileName: String, sha256: String): Boolean {
    val file = File(modelDir, safeName(fileName))
    val marker = markerFor(file)
    return file.isFile && marker.isFile && marker.readText().trim().equals(sha256, ignoreCase = true)
  }

  override fun downloadModel(url: String, fileName: String, sha256: String, promise: Promise) {
    if (downloading) {
      promise.reject("busy", "A download is already running")
      return
    }
    downloading = true
    downloadCancelled.set(false)
    Thread({
      try {
        promise.resolve(download(url, File(modelDir, safeName(fileName)), sha256))
      } catch (e: DownloadException) {
        promise.reject(e.code, e.message, e)
      } catch (e: IOException) {
        promise.reject(if (downloadCancelled.get()) "cancelled" else "network", e.message, e)
      } finally {
        downloading = false
      }
    }, "noor-model-download").start()
  }

  override fun cancelDownload() {
    downloadCancelled.set(true)
  }

  override fun deleteModel(fileName: String) {
    val file = File(modelDir, safeName(fileName))
    markerFor(file).delete()
    partFor(file).delete()
    file.delete()
  }

  private fun download(url: String, target: File, sha256: String): String {
    val part = partFor(target)
    markerFor(target).delete()
    var offset = if (part.isFile) part.length() else 0L
    val connection = (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 15_000
      readTimeout = 30_000
      if (offset > 0) setRequestProperty("Range", "bytes=$offset-")
    }
    try {
      val status = connection.responseCode
      if (status == HttpURLConnection.HTTP_OK) {
        offset = 0 // the server sent the whole file: start over
      } else if (status != HttpURLConnection.HTTP_PARTIAL) {
        throw DownloadException("network", "HTTP $status")
      }
      val total = offset + connection.contentLengthLong.coerceAtLeast(0)
      var received = offset
      var lastEmit = 0L
      connection.inputStream.use { input ->
        FileOutputStream(part, offset > 0).use { output ->
          val buffer = ByteArray(1 shl 16)
          while (true) {
            if (downloadCancelled.get()) throw DownloadException("cancelled", "Download cancelled")
            val n = input.read(buffer)
            if (n < 0) break
            output.write(buffer, 0, n)
            received += n
            val now = System.currentTimeMillis()
            if (now - lastEmit > 250) {
              lastEmit = now
              emitProgress(received, total)
            }
          }
        }
      }
      emitProgress(received, total)
    } finally {
      connection.disconnect()
    }
    if (!sha256Of(part).equals(sha256, ignoreCase = true)) {
      part.delete()
      throw DownloadException("checksum", "The downloaded model does not match its checksum")
    }
    if (target.exists()) target.delete()
    if (!part.renameTo(target)) throw DownloadException("storage", "Could not move the model into place")
    markerFor(target).writeText(sha256.lowercase())
    return target.absolutePath
  }

  private fun emitProgress(received: Long, total: Long) {
    val payload = Arguments.createMap().apply {
      putDouble("received", received.toDouble())
      putDouble("total", total.toDouble())
    }
    reactApplicationContext.emitDeviceEvent(DOWNLOAD_EVENT, payload)
  }

  private fun sha256Of(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(1 shl 16)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        digest.update(buffer, 0, n)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun partFor(file: File) = File(file.parentFile, "${file.name}.part")
  private fun markerFor(file: File) = File(file.parentFile, "${file.name}.verified")

  /** Only a plain file name, never a path. */
  private fun safeName(name: String): String {
    require(name.isNotEmpty() && !name.contains('/') && !name.contains('\\') && name != "." && name != "..") { "Invalid file name" }
    return name
  }

  private class DownloadException(val code: String, message: String) : IOException(message)

  // --- Microphone -------------------------------------------------------------------------------------------

  override fun startCapture(promise: Promise) {
    if (capturing) {
      promise.resolve(null)
      return
    }
    if (ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      promise.reject("permission", "RECORD_AUDIO is not granted")
      return
    }
    val minBuffer = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    if (minBuffer <= 0) {
      promise.reject("unavailable", "The microphone does not support 16 kHz mono")
      return
    }
    val record = try {
      AudioRecord(
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        SAMPLE_RATE,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        maxOf(minBuffer, CHUNK_SAMPLES * 2 * 2),
      )
    } catch (e: SecurityException) {
      promise.reject("permission", e.message, e)
      return
    }
    if (record.state != AudioRecord.STATE_INITIALIZED) {
      record.release()
      promise.reject("unavailable", "The microphone could not start")
      return
    }
    recorder = record
    capturing = true
    record.startRecording()
    captureThread = Thread({ captureLoop(record) }, "noor-recitation-mic").apply { start() }
    promise.resolve(null)
  }

  private fun captureLoop(record: AudioRecord) {
    val samples = ShortArray(CHUNK_SAMPLES)
    val bytes = ByteArray(CHUNK_SAMPLES * 2)
    while (capturing) {
      var filled = 0
      while (capturing && filled < CHUNK_SAMPLES) {
        val n = record.read(samples, filled, CHUNK_SAMPLES - filled)
        if (n < 0) {
          capturing = false
          break
        }
        filled += n
      }
      if (filled == 0) continue
      var sum = 0.0
      for (i in 0 until filled) {
        val s = samples[i].toInt()
        sum += (s * s).toDouble()
        bytes[i * 2] = (s and 0xff).toByte()
        bytes[i * 2 + 1] = ((s shr 8) and 0xff).toByte()
      }
      val payload = Arguments.createMap().apply {
        putString("data", Base64.encodeToString(bytes, 0, filled * 2, Base64.NO_WRAP))
        putDouble("level", sqrt(sum / filled) / 32768.0)
      }
      reactApplicationContext.emitDeviceEvent(AUDIO_EVENT, payload)
    }
  }

  override fun stopCapture() {
    capturing = false
    captureThread?.join(500)
    captureThread = null
    recorder?.let {
      try {
        it.stop()
      } catch (_: IllegalStateException) {
      }
      it.release()
    }
    recorder = null
  }

  override fun addListener(eventName: String) = Unit

  override fun removeListeners(count: Double) = Unit

  override fun invalidate() {
    stopCapture()
    downloadCancelled.set(true)
    super.invalidate()
  }

  companion object {
    const val AUDIO_EVENT = "NoorRecitationAudio"
    const val DOWNLOAD_EVENT = "NoorRecitationDownload"
    private const val SAMPLE_RATE = 16_000
    /** A quarter of a second. */
    private const val CHUNK_SAMPLES = SAMPLE_RATE / 4
  }
}
