package app.noor.mobile.clipboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import app.noor.mobile.specs.NativeNoorClipboardSpec
import com.facebook.react.bridge.ReactApplicationContext

/** Writes plain text to the clipboard (verse and tafsir copy, screen 09). Never reads it. */
class NoorClipboardModule(context: ReactApplicationContext) : NativeNoorClipboardSpec(context) {

  override fun copy(label: String, text: String) {
    val manager = reactApplicationContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    manager.setPrimaryClip(ClipData.newPlainText(label, text))
  }
}
