import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * NOOR's own compass module (Android, `app.noor.mobile.compass`). It reads the fused rotation-vector sensor,
 * falling back to accelerometer + magnetometer, and corrects magnetic north to true north with Android's
 * `GeomagneticField` for the given point.
 *
 * Emits `NoorCompassHeading` events: `{ heading, accuracy, headingAccuracy }` where `heading` is degrees
 * clockwise from true north (0–360), `accuracy` is Android's sensor status (0 unreliable … 3 high) and
 * `headingAccuracy` is the sensor's own estimate in degrees, or −1 when it gives none.
 */
export interface Spec extends TurboModule {
  isAvailable(): boolean;
  start(latitude: number, longitude: number): void;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('NoorCompass');
