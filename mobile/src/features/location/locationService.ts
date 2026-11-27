import { Linking, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import type { GeoPoint } from '../prayer/engine';
import { type City, nearestCity } from './cities';
import { useLocation } from './locationStore';

// Android's own location manager (no Google Play Services), and we ask for permission ourselves:
// the library's built-in request would also ask for precise location, which NOOR does not need (ADR-029).
Geolocation.setRNConfiguration({ skipPermissionRequests: true, locationProvider: 'android' });

export type LocateFailure = 'denied' | 'blocked' | 'unavailable';
export type LocateResult = { ok: true; point: GeoPoint; city: City } | { ok: false; reason: LocateFailure };

/** Foreground, approximate location only. `blocked` means the user chose "don't ask again". */
export async function requestApproximateLocationPermission(): Promise<'granted' | 'denied' | 'blocked'> {
  if (Platform.OS !== 'android') {
    return 'denied'; // iOS is not built yet (Android first).
  }
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return 'granted';
  }
  return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}

function currentPosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) =>
    Geolocation.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      reject,
      // Network provider is enough; a fix up to 10 minutes old is fine for prayer times and Qibla.
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 10 * 60 * 1000 },
    ),
  );
}

/** Screen 32 "تفعيل الموقع التلقائي (GPS)": permission, one fix, nearest city, saved on the device. */
export async function locateWithGps(): Promise<LocateResult> {
  const permission = await requestApproximateLocationPermission();
  if (permission !== 'granted') {
    return { ok: false, reason: permission };
  }

  let point: GeoPoint;
  try {
    point = await currentPosition();
  } catch {
    return { ok: false, reason: 'unavailable' };
  }

  const { city } = nearestCity(point);
  useLocation.getState().setLocation({ source: 'gps', ...point, cityId: city.id, timeZone: null });
  return { ok: true, point, city };
}

/** A city chosen by the user (popular-city links on screen 32; the full picker awaits design M14). */
export function chooseCity(city: City): void {
  useLocation.getState().setLocation({
    source: 'manual',
    latitude: city.latitude,
    longitude: city.longitude,
    cityId: city.id,
    timeZone: city.timeZone,
  });
}

export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}
