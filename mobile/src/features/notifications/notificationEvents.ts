import { AppState } from 'react-native';
import { type Event, EventType, type Notification } from '@notifee/react-native';
import { create } from 'zustand';
import { handleNotificationEvent } from './adhanScheduler';
import { ADHKAR_ID_PREFIX } from './adhkarPlan';
import type { AdhkarReminder } from './adhkarRemindersStore';
import { useInbox } from './inboxStore';
import { markOpened, rescheduleAdhkar } from './adhkarScheduler';

/** The reminder that was tapped, until the navigation has opened its page. */
export const usePressedReminder = create<{ reminder: AdhkarReminder | null }>()(() => ({ reminder: null }));

export function pressed(notification: Notification | undefined): void {
  if (notification?.id) {
    useInbox.getState().collect();
    useInbox.getState().markRead([notification.id.replace(/:again$/, '')]);
  }
  const reminder = notification?.data?.reminder;
  if (notification?.data?.kind === 'adhkar' && typeof reminder === 'string') {
    usePressedReminder.setState({ reminder: reminder as AdhkarReminder });
  }
}

/** Every notification event, with the app open or closed: tops the plans up and remembers a tapped reminder. */
export async function onNotificationEvent(event: Event): Promise<void> {
  const { type, detail } = event;
  if (type === EventType.PRESS) {
    pressed(detail.notification);
  }
  if (type === EventType.DELIVERED && detail.notification?.id?.startsWith(ADHKAR_ID_PREFIX)) {
    if (AppState.currentState === 'active') {
      markOpened();
    }
    await rescheduleAdhkar();
  }
  await handleNotificationEvent(event);
}
