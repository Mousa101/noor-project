import notifee, {
  AlarmType,
  AndroidNotificationSetting,
  AuthorizationStatus,
  EventType,
} from '@notifee/react-native';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import {
  DEFAULT_PRAYER_SETTINGS,
  prayerTimesForDate,
} from '../../prayer/engine';
import { usePrayerSettings } from '../../prayer/prayerSettingsStore';
import { ADHAN_PLAN_DAYS, planAdhanNotifications } from '../adhanPlan';
import { handleNotificationEvent, rescheduleAdhan } from '../adhanScheduler';
import { useNotificationPrefs } from '../notificationPrefsStore';

const mock = notifee as unknown as {
  __triggers: () => {
    notification: { id: string; title: string; body: string };
    trigger: { timestamp: number; alarmManager: { type: number } };
  }[];
  __reset: () => void;
  __setSettings: (s: unknown) => void;
};

const AMMAN = { latitude: 31.9554, longitude: 35.9454 };
const amman = {
  source: 'gps' as const,
  ...AMMAN,
  cityId: 250441,
  timeZone: 'Asia/Amman',
};
// 27 Nov 2026, 10:00 in Amman (UTC+3): after Fajr, before Dhuhr.
const NOW = new Date(Date.UTC(2026, 10, 27, 7, 0));

describe('planAdhanNotifications', () => {
  const plan = planAdhanNotifications({
    point: AMMAN,
    settings: DEFAULT_PRAYER_SETTINGS,
    placeName: 'عمّان',
    timeZone: 'Asia/Amman',
    now: NOW,
  });

  it('starts with the next prayer and never includes sunrise or past times', () => {
    expect(plan[0].prayer).toBe('dhuhr');
    expect(plan.every(p => p.time.getTime() > NOW.getTime())).toBe(true);
    expect(plan.some(p => (p.prayer as string) === 'sunrise')).toBe(false);
  });

  it('covers 14 days of five prayers, in time order, with unique ids', () => {
    expect(plan).toHaveLength(ADHAN_PLAN_DAYS * 5);
    const times = plan.map(p => p.time.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(plan.map(p => p.id)).size).toBe(plan.length);
  });

  it('uses the engine’s times exactly', () => {
    const today = prayerTimesForDate(
      AMMAN,
      { year: 2026, month: 11, day: 27 },
      DEFAULT_PRAYER_SETTINGS,
    ).times;
    expect(plan[0].time).toEqual(today.dhuhr);
    expect(plan[0].id).toBe('adhan:2026-11-27:dhuhr');
  });

  it('leaves out silenced prayers and adds the reminders in time order', () => {
    const custom = planAdhanNotifications({
      point: AMMAN,
      settings: DEFAULT_PRAYER_SETTINGS,
      placeName: 'عمّان',
      timeZone: 'Asia/Amman',
      now: NOW,
      days: 1,
      muted: ['asr'],
      before: true,
      iqamah: true,
    });
    expect(custom.slice(0, 4).map(p => `${p.prayer}:${p.kind}`)).toEqual(['dhuhr:before', 'dhuhr:adhan', 'dhuhr:iqamah', 'maghrib:before']);
    expect(custom[1].time.getTime() - custom[0].time.getTime()).toBe(15 * 60_000);
    expect(custom[2].time.getTime() - custom[1].time.getTime()).toBe(20 * 60_000);
    expect(new Set(custom.map(p => p.id)).size).toBe(custom.length);
  });

  it('uses the wording of the approved notifications centre (screen 02)', () => {
    expect(plan[0].title).toBe('حان الآن وقت أذان الظهر');
    expect(plan[0].body).toMatch(
      /^حسب توقيت عمّان \([٠-٩]{2}:[٠-٩]{2} [صم]\)$/,
    );
    expect(plan.find(p => p.prayer === 'fajr')!.title).toBe(
      'حان الآن وقت أذان الفجر',
    );
  });
});

describe('rescheduleAdhan', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mock.__reset();
    useLocation.setState({ location: { ...amman, savedAt: '' } });
    usePrayerSettings.setState({ ...DEFAULT_PRAYER_SETTINGS });
    useNotificationPrefs.setState({
      enabled: true,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
    });
  });

  it('schedules exact, idle-proof alarms for the plan', async () => {
    const outcome = await rescheduleAdhan(NOW);

    expect(outcome).toMatchObject({
      status: 'scheduled',
      count: 70,
      exact: true,
    });
    const triggers = mock.__triggers();
    expect(triggers).toHaveLength(70);
    expect(
      triggers.every(
        t =>
          t.trigger.alarmManager.type ===
          AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE,
      ),
    ).toBe(true);
  });

  it('plays the Makkah adhan on its own channel and retires the default-sound channel', async () => {
    await rescheduleAdhan(NOW);
    expect(notifee.deleteChannel).toHaveBeenCalledWith('adhan.v1');
    expect(notifee.deleteChannel).toHaveBeenCalledWith('adhan.v2');
    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'adhan.v3', sound: 'adhan_makkah' }),
    );
    const { notification } = mock.__triggers()[0] as unknown as {
      notification: { android: { channelId: string } };
    };
    expect(notification.android.channelId).toBe('adhan.v3');
  });

  it('falls back to inexact alarms when Android has not allowed exact ones', async () => {
    mock.__setSettings({
      authorizationStatus: AuthorizationStatus.AUTHORIZED,
      android: { alarm: AndroidNotificationSetting.DISABLED },
    });

    const outcome = await rescheduleAdhan(NOW);

    expect(outcome).toMatchObject({ status: 'scheduled', exact: false });
    expect(mock.__triggers()[0].trigger.alarmManager.type).toBe(
      AlarmType.SET_AND_ALLOW_WHILE_IDLE,
    );
  });

  it('replaces the previous plan instead of adding to it', async () => {
    await rescheduleAdhan(NOW);
    await rescheduleAdhan(new Date(NOW.getTime() + 6 * 3600 * 1000));
    const ids = mock.__triggers().map(t => t.notification.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('adhan:2026-11-27:dhuhr');
  });

  it('schedules nothing and clears old alarms when turned off, without location, or without permission', async () => {
    await rescheduleAdhan(NOW);
    useNotificationPrefs.setState({
      enabled: true,
      kinds: { adhan: false, adhkar: true, wird: true, sunan: true },
    });
    expect(await rescheduleAdhan(NOW)).toEqual({ status: 'off' });
    expect(mock.__triggers()).toHaveLength(0);

    useNotificationPrefs.setState({
      enabled: true,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
    });
    useLocation.setState({ location: null });
    expect(await rescheduleAdhan(NOW)).toEqual({ status: 'no-location' });

    useLocation.setState({ location: { ...amman, savedAt: '' } });
    mock.__setSettings({
      authorizationStatus: AuthorizationStatus.DENIED,
      android: { alarm: AndroidNotificationSetting.ENABLED },
    });
    expect(await rescheduleAdhan(NOW)).toEqual({ status: 'no-permission' });
    expect(mock.__triggers()).toHaveLength(0);
  });

  it('serialises concurrent calls', async () => {
    await Promise.all([
      rescheduleAdhan(NOW),
      rescheduleAdhan(NOW),
      rescheduleAdhan(NOW),
    ]);
    expect(mock.__triggers()).toHaveLength(70);
  });

  it('tops the plan up when an adhan is delivered', async () => {
    await handleNotificationEvent({
      type: EventType.DELIVERED,
      detail: { notification: { id: 'adhan:2026-11-27:dhuhr' } },
    });
    expect(mock.__triggers().length).toBeGreaterThan(0);
  });
});
