package app.noor.mobile.sound

import android.media.AudioAttributes
import android.media.SoundPool
import app.noor.mobile.R
import app.noor.mobile.specs.NativeNoorSoundSpec
import com.facebook.react.bridge.ReactApplicationContext

/**
 * Short UI sounds (Tasbeeh tick, screen 24). Uses the "sonification" usage, so the system media volume and
 * Do Not Disturb rules apply; the sound never plays when the user has silenced UI sounds that way.
 */
class NoorSoundModule(context: ReactApplicationContext) : NativeNoorSoundSpec(context) {

  private var pool: SoundPool? = null
  private var tickId = 0
  private var tickReady = false

  override fun load() {
    if (pool != null) return
    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    val created = SoundPool.Builder().setMaxStreams(3).setAudioAttributes(attributes).build()
    created.setOnLoadCompleteListener { _, id, status -> if (id == tickId && status == 0) tickReady = true }
    tickId = created.load(reactApplicationContext, R.raw.tasbeeh_tick, 1)
    pool = created
  }

  override fun playTick() {
    if (pool == null) load()
    if (tickReady) pool?.play(tickId, 1f, 1f, 1, 0, 1f)
  }

  override fun release() {
    pool?.release()
    pool = null
    tickReady = false
  }

  override fun invalidate() {
    release()
    super.invalidate()
  }
}
