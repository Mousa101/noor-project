package app.noor.mobile

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.modules.i18nmanager.I18nUtil

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // NOOR's own Turbo Modules (src/native): the Qibla compass sensor.
          add(NoorPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // NOOR is Arabic-first (DESIGN.md: RTL-native). Force RTL before React Native starts so the very
    // first frame is laid out right-to-left; LTR languages are handled per-text, not by flipping the app.
    val i18n = I18nUtil.instance
    i18n.allowRTL(this, true)
    i18n.forceRTL(this, true)
    loadReactNative(this)
  }
}
