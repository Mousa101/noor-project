import i18n from '../../shared/i18n/i18n';
import { addDays, type GeoPoint, localDateOf, PRAYER_ORDER, type PrayerSettings, prayerTimesForDate, prayerTimesForRange } from '../prayer/engine';
import { type AdhkarReminder, type AdhkarReminderSettings, DAILY_REMINDERS, SUNAN_REMINDERS, type TasbihRhythm } from './adhkarRemindersStore';

/** Shorter than the adhan's plan: Android allows an app 500 alarms in all. */
export const ADHKAR_PLAN_DAYS = 7;
export const ADHKAR_ID_PREFIX = 'adhkar:';
export const SNOOZE_MINUTES = 15;
const KAHF_HOUR = 9;
const QIYAM_BEFORE_MINUTES = 60;
const MINUTE = 60_000;
/** No reminder in these minutes after an adhan: a new notification's sound would cut the adhan off. */
export const QUIET_AFTER_ADHAN_MINUTES = 10;
const FRIDAY = 5;

/** Times of day in minutes. The design names the rhythms only; the hours are ours (UI_MAPPING §5.5). */
const hours = (...list: number[]) => list.map(h => h * 60);
const TASBIH_TIMES: Record<TasbihRhythm, readonly number[]> = {
  two: hours(8, 10, 12, 14, 16, 18, 20, 22),
  four: hours(9, 13, 17, 21),
  work: hours(9, 11, 13, 15, 17),
};
const SALAWAT_TIMES: readonly number[] = hours(10.5, 14.5, 18.5);

export interface PlannedReminder {
  id: string;
  reminder: AdhkarReminder;
  time: Date;
  title: string;
  body: string;
}

interface TimesInput {
  settings: AdhkarReminderSettings;
  /** Null without a saved location: the reminders that follow a prayer are then left out. */
  point: GeoPoint | null;
  prayer: PrayerSettings;
  timeZone: string | null;
  now: Date;
}

interface PlanInput extends TimesInput {
  /** Only these are planned (their switch and their group's switch are on). */
  active: readonly AdhkarReminder[];
  /** When NOOR was last in front: nothing before it is repeated. */
  lastOpened: Date | null;
  days?: number;
}

/** Reminders that follow a prayer time, and so need a location. */
export const needsLocation = (r: AdhkarReminder) => r === 'morning' || r === 'evening' || r === 'qiyam';

/**
 * The times of one reminder on the day `offset` days from today. Prayer-bound ones use the saved place's day and
 * times; the others follow the phone's own clock.
 */
export function reminderTimes(reminder: AdhkarReminder, offset: number, { settings, point, prayer, timeZone, now }: TimesInput): Date[] {
  if (needsLocation(reminder)) {
    if (!point) {
      return [];
    }
    const { times } = prayerTimesForDate(point, addDays(localDateOf(now, timeZone ?? undefined), offset), prayer);
    const time =
      reminder === 'morning'
        ? times.fajr.getTime() + settings.minutes.morning * MINUTE
        : reminder === 'evening'
        ? times.maghrib.getTime() - settings.minutes.evening * MINUTE
        : times.fajr.getTime() - QIYAM_BEFORE_MINUTES * MINUTE;
    return Number.isNaN(time) ? [] : [new Date(time)];
  }
  const at = (minutes: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 0, minutes);
  const friday = at(0).getDay() === FRIDAY;
  switch (reminder) {
    case 'sleep':
    case 'waking':
      return [at(settings.minutes[reminder])];
    case 'kahf':
      return friday ? [at(KAHF_HOUR * 60)] : [];
    case 'salawat':
      return friday ? SALAWAT_TIMES.map(at) : [];
    default:
      return TASBIH_TIMES[settings.rhythm].map(at);
  }
}

/** The reminders of the coming days, strictly after `now`, in time order. */
export function planAdhkarReminders(input: PlanInput): PlannedReminder[] {
  const { settings, active, now, lastOpened, days = ADHKAR_PLAN_DAYS } = input;
  const horizon = now.getTime() + days * 24 * 60 * MINUTE;
  const plan: PlannedReminder[] = [];
  for (const reminder of [...DAILY_REMINDERS, ...SUNAN_REMINDERS]) {
    if (!active.includes(reminder)) {
      continue;
    }
    const title = i18n.t(`reminders.${reminder}`);
    const body = i18n.t(`reminders.${reminder}Body`);
    const repeats = settings.snooze && reminder !== 'tasbih' && reminder !== 'salawat';
    // From yesterday: a reminder just before midnight may still be repeated after it.
    for (let offset = -1; offset <= days; offset++) {
      for (const time of reminderTimes(reminder, offset, input)) {
        const id = `${ADHKAR_ID_PREFIX}${reminder}:${time.getTime()}`;
        plan.push({ id, reminder, time, title, body });
        if (repeats && (!lastOpened || lastOpened.getTime() < time.getTime())) {
          plan.push({ id: `${id}:again`, reminder, time: new Date(time.getTime() + SNOOZE_MINUTES * MINUTE), title, body });
        }
      }
    }
  }
  const adhans = input.point
    ? prayerTimesForRange(input.point, addDays(localDateOf(now, input.timeZone ?? undefined), -1), days + 3, input.prayer).flatMap(d => PRAYER_ORDER.map(p => d.times[p].getTime()))
    : [];
  const quiet = QUIET_AFTER_ADHAN_MINUTES * MINUTE;
  return plan
    .map(p => {
      const adhan = adhans.find(a => p.time.getTime() >= a && p.time.getTime() < a + quiet);
      return adhan === undefined ? p : { ...p, time: new Date(adhan + quiet) };
    })
    .filter(p => p.time.getTime() > now.getTime() && p.time.getTime() <= horizon)
    .sort((a, b) => a.time.getTime() - b.time.getTime());
}
