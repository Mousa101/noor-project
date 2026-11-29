import { useEffect, useState } from 'react';
import { NativeEventEmitter, Platform } from 'react-native';
import NativeNoorCompass from '../../native/NativeNoorCompass';
import type { GeoPoint } from '../prayer/engine';
import { type CompassAccuracy, accuracyLevel, smoothHeading } from './qiblaModel';

export const COMPASS_EVENT = 'NoorCompassHeading';

interface HeadingEvent {
  heading: number;
  accuracy: number;
  headingAccuracy: number;
}

export type CompassReading =
  | { status: 'unavailable' }
  | { status: 'starting' }
  | { status: 'live'; heading: number; accuracy: CompassAccuracy; headingAccuracy: number | null };

export function compassSupported(): boolean {
  if (Platform.OS !== 'android' || !NativeNoorCompass) {
    return false; // iOS is not built yet (Android first).
  }
  try {
    return NativeNoorCompass.isAvailable();
  } catch {
    return false;
  }
}

/**
 * Live true-north heading while `active` (screen focused and app in the foreground). The sensor is stopped
 * otherwise, so the compass never runs in the background.
 */
export function useCompass(point: GeoPoint | null, active: boolean): CompassReading {
  const [supported] = useState(compassSupported);
  const [reading, setReading] = useState<CompassReading>(
    supported ? { status: 'starting' } : { status: 'unavailable' },
  );
  const latitude = point?.latitude;
  const longitude = point?.longitude;

  useEffect(() => {
    if (!supported || !active || latitude === undefined || longitude === undefined || !NativeNoorCompass) {
      return;
    }
    const module = NativeNoorCompass;
    const emitter = new NativeEventEmitter<{ [COMPASS_EVENT]: [HeadingEvent] }>(module);
    let smoothed: number | null = null;
    const sub = emitter.addListener(COMPASS_EVENT, (e: HeadingEvent) => {
      smoothed = smoothHeading(smoothed, e.heading);
      setReading({
        status: 'live',
        heading: smoothed,
        accuracy: accuracyLevel(e.accuracy),
        headingAccuracy: e.headingAccuracy >= 0 ? e.headingAccuracy : null,
      });
    });
    module.start(latitude, longitude);
    return () => {
      module.stop();
      sub.remove();
    };
  }, [supported, active, latitude, longitude]);

  return reading;
}
