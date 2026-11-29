package app.noor.mobile

import app.noor.mobile.compass.NoorCompassModule
import app.noor.mobile.specs.NativeNoorCompassSpec
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** NOOR's own native modules (Turbo Modules generated from `src/native`). */
class NoorPackage : BaseReactPackage() {

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    when (name) {
      NativeNoorCompassSpec.NAME -> NoorCompassModule(reactContext)
      else -> null
    }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      NativeNoorCompassSpec.NAME to ReactModuleInfo(
        NativeNoorCompassSpec.NAME,
        NativeNoorCompassSpec.NAME,
        false, // canOverrideExistingModule
        false, // needsEagerInit
        false, // isCxxModule
        true, // isTurboModule
      ),
    )
  }
}
