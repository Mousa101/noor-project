import { arabicDigits } from '../home/homeModel';
import { turnToQibla } from '../prayer/engine';

/** The design's demo script treats ±3° as "أنت تواجه القبلة الآن". */
export const ALIGN_TOLERANCE_DEGREES = 3;

/**
 * 16-point compass rose for "زاوية القبلة الدقيقة" (screen 23 shows "٢٤٧° WSW — غرب الجنوب").
 * Only WSW's Arabic label is designed; the others follow the same pattern (main direction first, then the
 * cardinal it leans toward) and are listed for confirmation in UI_MAPPING §5.5.
 */
const POINTS: ReadonlyArray<{ en: string; ar: string }> = [
  { en: 'N', ar: 'شمال' },
  { en: 'NNE', ar: 'شمال الشرق' },
  { en: 'NE', ar: 'شمال شرق' },
  { en: 'ENE', ar: 'شرق الشمال' },
  { en: 'E', ar: 'شرق' },
  { en: 'ESE', ar: 'شرق الجنوب' },
  { en: 'SE', ar: 'جنوب شرق' },
  { en: 'SSE', ar: 'جنوب الشرق' },
  { en: 'S', ar: 'جنوب' },
  { en: 'SSW', ar: 'جنوب الغرب' },
  { en: 'SW', ar: 'جنوب غرب' },
  { en: 'WSW', ar: 'غرب الجنوب' },
  { en: 'W', ar: 'غرب' },
  { en: 'WNW', ar: 'غرب الشمال' },
  { en: 'NW', ar: 'شمال غرب' },
  { en: 'NNW', ar: 'شمال الغرب' },
];

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function compassPoint(bearing: number): { en: string; ar: string } {
  return POINTS[Math.round(normalizeDegrees(bearing) / 22.5) % 16];
}

export function isFacingQibla(qibla: number, heading: number): boolean {
  return Math.abs(turnToQibla(qibla, heading)) <= ALIGN_TOLERANCE_DEGREES;
}

/** Low-pass filter on a circle: moves `previous` toward `next` by `alpha` along the shorter arc. */
export function smoothHeading(previous: number | null, next: number, alpha = 0.35): number {
  if (previous === null) {
    return normalizeDegrees(next);
  }
  const delta = ((next - previous + 540) % 360) - 180;
  return normalizeDegrees(previous + alpha * delta);
}

/**
 * Continuous dial angle: adds the shortest step to the previous unwrapped angle so the dial never spins the
 * long way round when the heading crosses north.
 */
export function unwrapAngle(previousUnwrapped: number | null, next: number): number {
  if (previousUnwrapped === null) {
    return next;
  }
  const delta = ((next - normalizeDegrees(previousUnwrapped) + 540) % 360) - 180;
  return previousUnwrapped + delta;
}

export type CompassAccuracy = 'high' | 'medium' | 'low';

/** Android sensor status: 3 high, 2 medium, 1 low, 0 unreliable. */
export function accuracyLevel(status: number): CompassAccuracy {
  return status >= 3 ? 'high' : status === 2 ? 'medium' : 'low';
}

/** "٢٤٧°" */
export function formatDegrees(deg: number): string {
  return `${arabicDigits(String(Math.round(normalizeDegrees(deg)) % 360))}°`;
}

/** Whole kilometres in Arabic-Indic digits with the Arabic thousands separator ("٣٬٢٤٥"). */
export function formatKm(km: number): string {
  const grouped = String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return arabicDigits(grouped);
}
