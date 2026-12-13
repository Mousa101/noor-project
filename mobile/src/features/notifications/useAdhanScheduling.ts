import { useEffect } from 'react';
import { AppState } from 'react-native';
import notifee from '@notifee/react-native';
import { useLocation } from '../location/locationStore';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { rescheduleAdhan } from './adhanScheduler';
import { useAdhkarReminders } from './adhkarRemindersStore';
import { markOpened, rescheduleAdhkar } from './adhkarScheduler';
import { onNotificationEvent } from './notificationEvents';
import { useNotificationPrefs } from './notificationPrefsStore';

/**
 * Keeps the adhan and adhkar alarms in step with the app: on start, on returning to the foreground (the user may have
 * granted exact alarms or crossed a time zone), and whenever location, prayer settings or toggles change.
 */
export function useAdhanScheduling(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) {
        clearTimeout(timer);
      }
      // Coalesce bursts (several settings changed together).
      timer = setTimeout(() => {
        rescheduleAdhan().catch(() => undefined);
        rescheduleAdhkar().catch(() => undefined);
      }, 300);
    };

    const opened = () => {
      markOpened();
      schedule();
    };

    opened();
    const subscriptions = [
      AppState.addEventListener(
        'change',
        state => state === 'active' && opened(),
      ),
      { remove: useLocation.subscribe(schedule) },
      { remove: usePrayerSettings.subscribe(schedule) },
      { remove: useNotificationPrefs.subscribe(schedule) },
      { remove: useAdhkarReminders.subscribe(schedule) },
      {
        remove: notifee.onForegroundEvent(event => {
          onNotificationEvent(event).catch(() => undefined);
        }),
      },
    ];

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      subscriptions.forEach(s => s.remove());
    };
  }, []);
}
