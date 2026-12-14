import React from 'react';
import { configure, fireEvent, render, screen } from '@testing-library/react-native';
import { EventType } from '@notifee/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { rescheduleAdhan } from '../adhanScheduler';
import { type InboxItem, unreadCount, useInbox } from '../inboxStore';
import { onNotificationEvent } from '../notificationEvents';
import { useNotificationPrefs } from '../notificationPrefsStore';
import { NotificationsBell, NotificationsScreen } from '../NotificationsScreen';

// The first test loads the Quran file.
configure({ asyncUtilTimeout: 5000 });
const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: mockDispatch, goBack: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const item = (id: string, at: number, extra: Partial<InboxItem> = {}): InboxItem => ({ id, at, source: 'adhan', title: `عنوان ${id}`, body: 'نص', ...extra });
const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  useInbox.setState({ planned: { adhan: [], adhkar: [] }, items: [], read: [] });
  useNotificationPrefs.setState({ enabled: true, kinds: { adhan: true, adhkar: true, wird: true, sunan: true }, muted: [], before: false, iqamah: false });
});

describe('inbox', () => {
  it('lists what came due, once, even if the app was closed and the plan is replaced', () => {
    const now = 100 * DAY;
    const { plan } = useInbox.getState();
    plan('adhan', [item('a', now + HOUR), item('b', now + 2 * HOUR)], now);
    expect(useInbox.getState().items).toHaveLength(0);
    plan('adhan', [item('b', now + 2 * HOUR), item('c', now + 3 * HOUR)], now + HOUR);
    plan('adhkar', [item('d', now + 5 * HOUR, { source: 'adhkar' })], now + 2 * HOUR);
    useInbox.getState().collect(now + 2 * HOUR);
    expect(useInbox.getState().items.map(i => i.id)).toEqual(['b', 'a']);
    expect(useInbox.getState().planned.adhan.map(i => i.id)).toEqual(['c']);
  });

  it('keeps a week', () => {
    const now = 100 * DAY;
    useInbox.setState({ items: [item('old', now - 8 * DAY), item('new', now - DAY)], read: ['old', 'new'] });
    useInbox.getState().collect(now);
    expect(useInbox.getState().items.map(i => i.id)).toEqual(['new']);
    expect(useInbox.getState().read).toEqual(['new']);
  });

  it('is filled by the adhan plan, and a tapped notification is read', async () => {
    useLocation.setState({ location: { latitude: 31.9554, longitude: 35.9454, source: 'gps', cityId: 250441, timeZone: 'Asia/Amman', savedAt: '' } });
    await rescheduleAdhan(new Date(Date.now() - DAY));
    useInbox.getState().collect();
    expect(useInbox.getState().items).toHaveLength(5);
    const { id } = useInbox.getState().items[0];
    await onNotificationEvent({ type: EventType.PRESS, detail: { notification: { id, data: { kind: 'adhan' } } } });
    expect(unreadCount(useInbox.getState())).toBe(4);
  });
});

describe('notifications (02)', () => {
  const now = Date.now();
  beforeEach(() => useInbox.setState({ items: [item('a', now - 1000), item('m', now - 2000, { source: 'adhkar', reminder: 'morning' }), item('y', now - 2 * DAY)] }));

  it('filters, opens the page of each, and marks it read', async () => {
    await wrap(<NotificationsScreen />);
    expect(screen.getByTestId('inbox-unread')).toHaveTextContent(/٣/);
    await fireEvent.press(screen.getByTestId('inbox-filter-adhkar'));
    expect(screen.queryByTestId('inbox-a')).toBeNull();
    await fireEvent.press(screen.getByTestId('inbox-m'));
    expect(mockDispatch.mock.calls[0][0].payload).toMatchObject({ name: 'AdhkarReader', params: { wird: 'morning' } });
    await fireEvent.press(screen.getByTestId('inbox-filter-all'));
    await fireEvent.press(screen.getByTestId('inbox-a'));
    expect(mockDispatch.mock.calls[1][0].payload).toMatchObject({ name: 'PrayerTimes' });
    expect(useInbox.getState().read).toEqual(['m', 'a']);
  });

  it('marks everything read', async () => {
    await wrap(<NotificationsScreen />);
    await fireEvent.press(screen.getByTestId('inbox-read-all'));
    expect(screen.queryAllByTestId('inbox-dot')).toHaveLength(0);
    expect(screen.queryByTestId('inbox-read-all')).toBeNull();
  });

  it('says when there is nothing', async () => {
    useInbox.setState({ items: [] });
    await wrap(<NotificationsScreen />);
    expect(screen.getByTestId('inbox-empty')).toBeTruthy();
  });

  it('shows a dot on the bell until all is read', async () => {
    await wrap(<NotificationsBell testID="bell" />);
    expect(screen.getByTestId('bell-dot')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bell'));
    expect(mockNavigate).toHaveBeenCalledWith('Notifications');
  });
});
