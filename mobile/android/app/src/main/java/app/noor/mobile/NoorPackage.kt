package app.noor.mobile

import app.noor.mobile.clipboard.NoorClipboardModule
import app.noor.mobile.compass.NoorCompassModule
import app.noor.mobile.recitation.NoorRecitationModule
import app.noor.mobile.recorder.NoorRecorderModule
import app.noor.mobile.sound.NoorSoundModule
import app.noor.mobile.specs.NativeNoorClipboardSpec
import app.noor.mobile.specs.NativeNoorCompassSpec
import app.noor.mobile.specs.NativeNoorRecitationSpec
import app.noor.mobile.specs.NativeNoorRecorderSpec
import app.noor.mobile.specs.NativeNoorSoundSpec
import app.noor.mobile.text.NoorTextViewManager
import com.facebook.react.BaseReactPackage
import com.facebook.react.ViewManagerOnDemandReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.views.text.ReactTextViewManager

/** NOOR's own native modules (Turbo Modules generated from `src/native`) and its replacement for the text view. */
class NoorPackage : BaseReactPackage(), ViewManagerOnDemandReactPackage {

  override fun getViewManagerNames(reactContext: ReactApplicationContext): Collection<String> = listOf(ReactTextViewManager.REACT_CLASS)

  override fun createViewManager(reactContext: ReactApplicationContext, viewManagerName: String): ViewManager<*, *>? =
    if (viewManagerName == ReactTextViewManager.REACT_CLASS) NoorTextViewManager() else null

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    when (name) {
      NativeNoorCompassSpec.NAME -> NoorCompassModule(reactContext)
      NativeNoorSoundSpec.NAME -> NoorSoundModule(reactContext)
      NativeNoorClipboardSpec.NAME -> NoorClipboardModule(reactContext)
      NativeNoorRecitationSpec.NAME -> NoorRecitationModule(reactContext)
      NativeNoorRecorderSpec.NAME -> NoorRecorderModule(reactContext)
      else -> null
    }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    listOf(
      NativeNoorCompassSpec.NAME,
      NativeNoorSoundSpec.NAME,
      NativeNoorClipboardSpec.NAME,
      NativeNoorRecitationSpec.NAME,
      NativeNoorRecorderSpec.NAME,
    ).associateWith { name ->
      ReactModuleInfo(
        name,
        name,
        false, // canOverrideExistingModule
        false, // needsEagerInit
        false, // isCxxModule
        true, // isTurboModule
      )
    }
  }
}
