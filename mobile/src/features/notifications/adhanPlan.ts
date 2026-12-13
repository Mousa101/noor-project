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
/** The design's reminders (03): before the adhan, and after it at the usual time of the iqamah. */
export const BEFORE_MINUTES = 15;
export const IQAMAH_MINUTES = 20;
const MINUTE = 60_000;

export type AdhanKind = 'adhan' | 'before' | 'iqamah';

export interface PlannedAdhan {
  id: string;
  kind: AdhanKind;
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
  /** Prayers to leave out, and the reminders to add. */
  muted?: readonly PrayerName[];
  before?: boolean;
  iqamah?: boolean;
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
  muted = [],
  before = false,
  iqamah = false,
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
      if (muted.includes(prayer)) {
        continue;
      }
      const adhan = day.times[prayer];
      const id = `${ADHAN_ID_PREFIX}${key}:${prayer}`;
      const words = { prayer: i18n.t(`prayers.${prayer}`), place: placeName, time: clock.format(adhan) };
      const entries: PlannedAdhan[] = [
        { id, kind: 'adhan', prayer, time: adhan, title: i18n.t('adhan.title', words), body: i18n.t('adhan.body', words) },
      ];
      if (before) {
        const time = new Date(adhan.getTime() - BEFORE_MINUTES * MINUTE);
        entries.push({ id: `${id}:before`, kind: 'before', prayer, time, title: i18n.t('adhan.beforeTitle', words), body: i18n.t('adhan.beforeBody', words) });
      }
      if (iqamah) {
        const time = new Date(adhan.getTime() + IQAMAH_MINUTES * MINUTE);
        entries.push({ id: `${id}:iqamah`, kind: 'iqamah', prayer, time, title: i18n.t('adhan.iqamahTitle', words), body: i18n.t('adhan.iqamahBody', words) });
      }
      plan.push(...entries.filter(e => e.time.getTime() > now.getTime()));
    }
  }

  const horizon = now.getTime() + days * 24 * 60 * 60 * 1000;
  return plan.filter(p => p.time.getTime() <= horizon).sort((a, b) => a.time.getTime() - b.time.getTime());
}
