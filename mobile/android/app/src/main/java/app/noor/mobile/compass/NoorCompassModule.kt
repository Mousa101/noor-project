package app.noor.mobile.compass

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.SystemClock
import android.view.Surface
import android.view.WindowManager
import app.noor.mobile.specs.NativeNoorCompassSpec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import kotlin.math.abs

/**
 * Heading for the Qibla compass (screen 23). Degrees clockwise from true north, in the direction the user
 * faces: the top edge of the phone when it lies flat, the back camera when it is held upright.
 * Location never leaves the device: latitude/longitude are only used for the local declination model.
 */
class NoorCompassModule(context: ReactApplicationContext) : NativeNoorCompassSpec(context), SensorEventListener {

  private val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
  private val rotationSensor: Sensor? = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
  private val accelSensor: Sensor? = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
  private val magnetSensor: Sensor? = sensors.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

  private var running = false
  private var declination = 0f
  /** Android sensor status of the magnetometer (what figure-8 calibration fixes). */
  private var accuracy = SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM
  private var upright = false

  private val rotation = FloatArray(9)
  private val display = FloatArray(9)
  private val remapped = FloatArray(9)
  private val orientation = FloatArray(3)
  private var gravity: FloatArray? = null
  private var geomagnetic: FloatArray? = null

  private var lastEmitAt = 0L
  private var lastHeading = Float.NaN

  override fun isAvailable(): Boolean = rotationSensor != null || (accelSensor != null && magnetSensor != null)

  override fun start(latitude: Double, longitude: Double) {
    declination = GeomagneticField(
      latitude.toFloat(), longitude.toFloat(), 0f, System.currentTimeMillis(),
    ).declination
    if (running) return
    running = true
    lastHeading = Float.NaN
    if (rotationSensor != null) {
      sensors.registerListener(this, rotationSensor, SensorManager.SENSOR_DELAY_UI)
    } else if (accelSensor != null) {
      sensors.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_UI)
    }
    // Registered in both modes: its accuracy status tells whether the compass needs calibrating.
    magnetSensor?.let { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
  }

  override fun stop() {
    if (!running) return
    running = false
    sensors.unregisterListener(this)
    gravity = null
    geomagnetic = null
  }

  override fun addListener(eventName: String) = Unit

  override fun removeListeners(count: Double) = Unit

  override fun invalidate() {
    stop()
    super.invalidate()
  }

  override fun onAccuracyChanged(sensor: Sensor, newAccuracy: Int) {
    if (sensor.type == Sensor.TYPE_MAGNETIC_FIELD) accuracy = newAccuracy
  }

  override fun onSensorChanged(event: SensorEvent) {
    var headingAccuracy = -1f
    when (event.sensor.type) {
      Sensor.TYPE_ROTATION_VECTOR -> {
        SensorManager.getRotationMatrixFromVector(rotation, event.values)
        if (event.values.size > 4 && event.values[4] >= 0f) {
          headingAccuracy = Math.toDegrees(event.values[4].toDouble()).toFloat()
        }
      }
      Sensor.TYPE_ACCELEROMETER -> {
        gravity = event.values.clone()
        if (rotationSensor != null) return
        val g = gravity ?: return
        val m = geomagnetic ?: return
        if (!SensorManager.getRotationMatrix(rotation, null, g, m)) return
      }
      Sensor.TYPE_MAGNETIC_FIELD -> {
        geomagnetic = event.values.clone()
        accuracy = event.accuracy
        return
      }
      else -> return
    }
    emit(headingFromRotation(), headingAccuracy)
  }

  private fun headingFromRotation(): Float {
    // 1. Follow the screen: the app is not locked to portrait.
    val (axisX, axisY) = when (currentDisplayRotation()) {
      Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
      Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
      Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
      else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
    }
    SensorManager.remapCoordinateSystem(rotation, axisX, axisY, display)

    // 2. Held upright, the flat azimuth is unstable: use the direction of the back camera instead.
    // display[8] is the cosine of the tilt from flat; hysteresis keeps it from flickering near 60°.
    val tilt = abs(display[8])
    upright = if (upright) tilt < 0.55f else tilt < 0.45f
    val matrix = if (upright) {
      SensorManager.remapCoordinateSystem(display, SensorManager.AXIS_X, SensorManager.AXIS_Z, remapped)
      remapped
    } else {
      display
    }

    SensorManager.getOrientation(matrix, orientation)
    val magnetic = Math.toDegrees(orientation[0].toDouble()).toFloat()
    return ((magnetic + declination) % 360f + 360f) % 360f
  }

  @Suppress("DEPRECATION")
  private fun currentDisplayRotation(): Int {
    val activity = reactApplicationContext.currentActivity
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && activity != null) {
      activity.display?.rotation ?: Surface.ROTATION_0
    } else {
      (reactApplicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.rotation
    }
  }

  private fun emit(heading: Float, headingAccuracy: Float) {
    val now = SystemClock.elapsedRealtime()
    val delta = if (lastHeading.isNaN()) 360f else abs(((heading - lastHeading + 540f) % 360f) - 180f)
    // About 20 updates a second at most, and only when the heading actually moved.
    if (now - lastEmitAt < 50 || delta < 0.3f) return
    lastEmitAt = now
    lastHeading = heading
    val payload = Arguments.createMap().apply {
      putDouble("heading", heading.toDouble())
      putInt("accuracy", accuracy)
      putDouble("headingAccuracy", headingAccuracy.toDouble())
    }
    reactApplicationContext.emitDeviceEvent(EVENT, payload)
  }

  companion object {
    const val EVENT = "NoorCompassHeading"
  }
}
