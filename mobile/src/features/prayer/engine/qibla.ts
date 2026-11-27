import { Coordinates, Qibla } from 'adhan';
import { assertValidPoint } from './prayerTimes';
import type { GeoPoint } from './types';

/** The Kaaba, as used by the `adhan` library's Qibla calculation (so bearing and distance agree). */
export const KAABA: GeoPoint = { latitude: 21.4225241, longitude: 39.8261818 };

const MEAN_EARTH_RADIUS_KM = 6371.0088;

/** Great-circle bearing to the Kaaba in degrees clockwise from true north, 0 ≤ b < 360 (screen 23, Home tile). */
export function qiblaBearing(point: GeoPoint): number {
  assertValidPoint(point);
  const bearing = Qibla(new Coordinates(point.latitude, point.longitude));
  return ((bearing % 360) + 360) % 360;
}

/** Great-circle distance to the Kaaba in kilometres (screen 23 "المسافة إلى الكعبة"). */
export function distanceToKaabaKm(point: GeoPoint): number {
  assertValidPoint(point);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(KAABA.latitude - point.latitude);
  const dLon = toRad(KAABA.longitude - point.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(point.latitude)) * Math.cos(toRad(KAABA.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * MEAN_EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Signed turn from the device heading to the Qibla, in degrees within (−180, 180]: positive means turn
 * clockwise (right). `heading` is the compass heading in degrees from true north.
 */
export function turnToQibla(qibla: number, heading: number): number {
  const diff = (((qibla - heading) % 360) + 360) % 360;
  return diff > 180 ? diff - 360 : diff;
}
