package app.noor.mobile.text

import android.os.Build
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.views.text.ReactTextView
import com.facebook.react.views.text.ReactTextViewManager

/**
 * React Native's `<Text>`, drawn with the widths it was measured with. From Android 15 a TextView breaks lines by how far
 * its letters are drawn (`useBoundsForWidth`), while React Native 0.88 sizes the view by their advance widths. Arabic
 * letters reach a little further than their advance, so text in a view of exactly its own width lost its last word to a
 * second line outside the view (titles and buttons on 09 and 17).
 */
class NoorTextViewManager : ReactTextViewManager() {
  override fun createViewInstance(context: ThemedReactContext): ReactTextView =
    super.createViewInstance(context).apply {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
        useBoundsForWidth = false
      }
    }
}
