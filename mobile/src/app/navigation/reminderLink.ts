import { useEffect } from 'react';
import notifee from '@notifee/react-native';
import { CommonActions, createNavigationContainerRef } from '@react-navigation/native';
import { pressed, usePressedReminder } from '../../features/notifications/notificationEvents';
import { reminderRoute } from '../../features/notifications/reminderRoute';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** Opens the page of a tapped reminder, once the main app is showing (not during the first launch's steps). */
export function openPressedReminder(): void {
  const { reminder } = usePressedReminder.getState();
  if (reminder && navigationRef.isReady() && navigationRef.getRootState()?.routeNames.includes('Main')) {
    usePressedReminder.setState({ reminder: null });
    const { name, params } = reminderRoute(reminder);
    navigationRef.dispatch(CommonActions.navigate(name, params));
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
