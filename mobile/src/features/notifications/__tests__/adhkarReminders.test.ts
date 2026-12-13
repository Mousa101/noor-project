import notifee, { EventType } from '@notifee/react-native';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { DEFAULT_PRAYER_SETTINGS, prayerTimesForDate } from '../../prayer/engine';
import { usePrayerSettings } from '../../prayer/prayerSettingsStore';
import { rescheduleAdhan } from '../adhanScheduler';
import { planAdhkarReminders } from '../adhkarPlan';
import { type AdhkarReminder, DAILY_REMINDERS, DEFAULT_ADHKAR_REMINDERS, SUNAN_REMINDERS, useAdhkarReminders } from '../adhkarRemindersStore';
import { rescheduleAdhkar } from '../adhkarScheduler';
import { onNotificationEvent, usePressedReminder } from '../notificationEvents';
import { useNotificationPrefs } from '../notificationPrefsStore';

const mock = notifee as unknown as {
  __triggers: () => { notification: { id: string; android: { channelId: string } } }[];
  __reset: () => void;
};
const AMMAN = { latitude: 31.9554, longitude: 35.9454 };
// Friday 27 Nov 2026, 00:30 on the phone's clock.
const NOW = new Date(2026, 10, 27, 0, 30);
const HOUR = 60 * 60_000;
const ALL: AdhkarReminder[] = [...DAILY_REMINDERS, ...SUNAN_REMINDERS];

const plan = (change = {}) =>
  planAdhkarReminders({ settings: DEFAULT_ADHKAR_REMINDERS, active: ALL, point: AMMAN, prayer: DEFAULT_PRAYER_SETTINGS, timeZone: 'Asia/Amman', now: NOW, lastOpened: null, ...change });
const alarms = (prefix: string) => mock.__triggers().filter(t => t.notification.id.startsWith(prefix));

describe('planAdhkarReminders', () => {
  it('follows Fajr and sunset, in time order with unique ids', () => {
    const all = plan();
    const { times } = prayerTimesForDate(AMMAN, { year: 2026, month: 11, day: 28 }, DEFAULT_PRAYER_SETTINGS);
    const of = (r: AdhkarReminder) => all.filter(p => p.reminder === r).map(p => p.time.getTime());
    expect(of('morning')).toContain(times.fajr.getTime() + HOUR / 2);
    expect(of('evening')).toContain(times.maghrib.getTime() - HOUR);
    expect(of('qiyam')).toContain(times.fajr.getTime() - HOUR);
    const order = all.map(p => p.time.getTime());
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(all.map(p => p.id)).size).toBe(all.length);
  });

  it('never sounds over an adhan', () => {
    const { times } = prayerTimesForDate(AMMAN, { year: 2026, month: 11, day: 27 }, DEFAULT_PRAYER_SETTINGS);
    const settings = { ...DEFAULT_ADHKAR_REMINDERS, minutes: { ...DEFAULT_ADHKAR_REMINDERS.minutes, morning: 0 } };
    expect(plan({ settings, active: ['morning'] })[0].time.getTime()).toBe(times.fajr.getTime() + HOUR / 6);
  });

  it('keeps the Friday reminders to Friday', () => {
    const friday = plan().filter(p => p.reminder === 'kahf' || p.reminder === 'salawat');
    expect(friday.length).toBeGreaterThan(0);
    expect(friday.every(p => p.time.getDay() === 5)).toBe(true);
  });

  it("stays, with the adhan's plan, under Android's limit of 500 alarms", () => {
    const most = plan({ settings: { ...DEFAULT_ADHKAR_REMINDERS, rhythm: 'two', snooze: true } });
    // Fourteen days of five prayers, each with both reminders.
    expect(most.length + 14 * 5 * 3).toBeLessThan(450);
  });

  it('repeats after 15 minutes unless the app was opened', () => {
    const settings = { ...DEFAULT_ADHKAR_REMINDERS, snooze: true };
    const sleep = new Date(2026, 10, 27, 22, 30).getTime();
    const now = new Date(2026, 10, 27, 22, 31);
    const next = (lastOpened: Date) => plan({ settings, active: ['sleep'], now, lastOpened })[0].time.getTime();
    expect(next(new Date(sleep - 1000))).toBe(sleep + HOUR / 4);
    expect(next(now)).toBe(new Date(2026, 10, 28, 22, 30).getTime());
  });

  it('leaves out only what follows a prayer when there is no location', () => {
    expect(new Set(plan({ point: null }).map(p => p.reminder))).toEqual(new Set(['sleep', 'waking', 'kahf', 'salawat', 'tasbih']));
  });
});

describe('rescheduleAdhkar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mock.__reset();
    useLocation.setState({ location: { ...AMMAN, source: 'gps', cityId: 250441, timeZone: 'Asia/Amman', savedAt: '' } });
    usePrayerSettings.setState({ ...DEFAULT_PRAYER_SETTINGS });
    useAdhkarReminders.setState({ settings: DEFAULT_ADHKAR_REMINDERS });
    useNotificationPrefs.setState({ enabled: true, kinds: { adhan: true, adhkar: true, wird: true, sunan: true }, muted: [], before: false, iqamah: false });
    usePressedReminder.setState({ reminder: null });
  });

  it('sets the chosen reminders beside the adhan, and neither removes the other', async () => {
    await rescheduleAdhan(NOW);
    const adhan = alarms('adhan:').length;
    const count = await rescheduleAdhkar(NOW);
    expect(count).toBeGreaterThan(0);
    await rescheduleAdhkar(NOW);
    await rescheduleAdhan(NOW);
    expect(alarms('adhkar:')).toHaveLength(count);
    expect(alarms('adhan:')).toHaveLength(adhan);
  });

  it('honours the onboarding switches', async () => {
    useNotificationPrefs.getState().setKind('sunan', false);
    await rescheduleAdhkar(NOW);
    expect(alarms('adhkar:kahf')).toHaveLength(0);
    expect(alarms('adhkar:morning').length).toBeGreaterThan(0);
    useNotificationPrefs.getState().setEnabled(false);
    await rescheduleAdhkar(NOW);
    expect(alarms('adhkar:')).toHaveLength(0);
  });

  it('uses a channel without sound when silent', async () => {
    useAdhkarReminders.getState().save({ ...DEFAULT_ADHKAR_REMINDERS, sound: 'silent', vibration: false });
    await rescheduleAdhkar(NOW);
    expect((notifee.createChannel as jest.Mock).mock.calls[0][0]).not.toHaveProperty('sound');
    expect(alarms('adhkar:')[0].notification.android.channelId).toBe('adhkar.silent.still.v1');
  });

  it('remembers a tapped reminder and tops the plan up on delivery', async () => {
    const notification = { id: 'adhkar:morning:1', data: { kind: 'adhkar', reminder: 'morning' } };
    await onNotificationEvent({ type: EventType.PRESS, detail: { notification } });
    expect(usePressedReminder.getState().reminder).toBe('morning');
    await onNotificationEvent({ type: EventType.DELIVERED, detail: { notification } });
    expect(alarms('adhkar:').length).toBeGreaterThan(0);
  });
});
