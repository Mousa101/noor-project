import i18n from '../../shared/i18n/i18n';
import {
  type GeoPoint,
  localDateOf,
  PRAYER_ORDER,
  type PrayerName,
  type PrayerSettings,
  prayerTimesForRange,
} from '../prayer/engine';

/** How far ahead alarms are kept. Topped up on every app start and every delivered adhan. */
export const ADHAN_PLAN_DAYS = 14;
export const ADHAN_ID_PREFIX = 'adhan:';

export interface PlannedAdhan {
  id: string;
  prayer: PrayerName;
  time: Date;
  title: string;
  body: string;
}

interface PlanInput {
  point: GeoPoint;
  settings: PrayerSettings;
  /** City shown in the body, e.g. "عمّان". */
  placeName: string;
  /** IANA zone for "today" and for the time in the body; device zone when null. */
  timeZone: string | null;
  now: Date;
  days?: number;
}

/**
 * The adhan notifications for the coming days, strictly after `now`. Wording follows the approved
 * notifications centre (screen 02): "حان الآن وقت أذان العصر" / "حسب توقيت الرياض (٠٣:٢٥ م)".
 * The reciter part of that line is omitted until a licensed adhan recording exists (D-15).
 */
export function planAdhanNotifications({
  point,
  settings,
  placeName,
  timeZone,
  now,
  days = ADHAN_PLAN_DAYS,
}: PlanInput): PlannedAdhan[] {
  const zone = timeZone ?? undefined;
  const clock = new Intl.DateTimeFormat('ar-u-nu-arab', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: zone,
  });
  const start = localDateOf(now, zone);

  const plan: PlannedAdhan[] = [];
  for (const day of prayerTimesForRange(point, start, days + 1, settings)) {
    const key = `${day.date.year}-${String(day.date.month).padStart(
      2,
      '0',
    )}-${String(day.date.day).padStart(2, '0')}`;
    for (const prayer of PRAYER_ORDER) {
      const time = day.times[prayer];
      if (time.getTime() <= now.getTime()) {
        continue;
      }
      plan.push({
        id: `${ADHAN_ID_PREFIX}${key}:${prayer}`,
        prayer,
        time,
        title: i18n.t('adhan.title', { prayer: i18n.t(`prayers.${prayer}`) }),
        body: i18n.t('adhan.body', {
          place: placeName,
          time: clock.format(time),
        }),
      });
    }
  }

  const horizon = now.getTime() + days * 24 * 60 * 60 * 1000;
  return plan.filter(p => p.time.getTime() <= horizon);
}
