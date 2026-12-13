import { useEffect } from 'react';
import notifee from '@notifee/react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import type { AdhkarReminder } from '../../features/notifications/adhkarRemindersStore';
import { pressed, usePressedReminder } from '../../features/notifications/notificationEvents';
import { surahStartPage } from '../../features/quran/quranData';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const AL_KAHF = 18;
/** Chapters of Hisn al-Muslim: on waking, before sleep, and on the prayer upon the Prophet ﷺ. */
const CHAPTERS = { waking: 1, sleep: 28, salawat: 107 };

function open(reminder: AdhkarReminder): void {
  switch (reminder) {
    case 'morning':
    case 'evening':
      return navigationRef.navigate('AdhkarReader', { wird: reminder });
    case 'sleep':
    case 'waking':
    case 'salawat':
      return navigationRef.navigate('AdhkarChapter', { chapterIds: [CHAPTERS[reminder]] });
    case 'kahf':
      return navigationRef.navigate('MushafReader', { page: surahStartPage(AL_KAHF) });
    case 'tasbih':
      return navigationRef.navigate('Tasbeeh');
    case 'qiyam':
      return navigationRef.navigate('PrayerTimes');
  }
}

/** Opens the page of a tapped reminder, once the main app is showing (not during the first launch's steps). */
export function openPressedReminder(): void {
  const { reminder } = usePressedReminder.getState();
  if (reminder && navigationRef.isReady() && navigationRef.getRootState()?.routeNames.includes('Main')) {
    usePressedReminder.setState({ reminder: null });
    open(reminder);
  }
}

export function useReminderLink(): void {
  useEffect(() => {
    const stop = usePressedReminder.subscribe(openPressedReminder);
    // The tap that started the app.
    notifee
      .getInitialNotification()
      .then(initial => pressed(initial?.notification))
      .catch(() => undefined);
    return stop;
  }, []);
}
