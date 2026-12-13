import React from 'react';
import { Alert } from 'react-native';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { usePreventRemove } from '@react-navigation/native';
import notifee from '@notifee/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { DEFAULT_ADHKAR_REMINDERS, useAdhkarReminders } from '../../notifications/adhkarRemindersStore';
import { useNotificationPrefs } from '../../notifications/notificationPrefsStore';
import { AdhkarRemindersScreen } from '../AdhkarRemindersScreen';

// The first test loads the Quran file.
configure({ asyncUtilTimeout: 5000 });
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

const open = () =>
  render(
    <ThemeProvider>
      <AdhkarRemindersScreen />
    </ThemeProvider>,
  );
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const saved = () => useAdhkarReminders.getState().settings;
/** Whether leaving now would ask first. */
const asksBeforeLeaving = () => (usePreventRemove as jest.Mock).mock.lastCall![0];

beforeEach(() => {
  jest.clearAllMocks();
  (notifee as unknown as { __reset: () => void }).__reset();
  useLocation.setState({ location: { latitude: 31.9554, longitude: 35.9454, source: 'gps', cityId: 250441, timeZone: 'Asia/Amman', savedAt: '' } });
  useAdhkarReminders.setState({ settings: DEFAULT_ADHKAR_REMINDERS });
  useNotificationPrefs.setState({ enabled: true, kinds: { adhan: true, adhkar: true, wird: true, sunan: true } });
});

describe('adhkar reminders (15)', () => {
  it('changes nothing until it is saved', async () => {
    await open();
    expect(screen.getByTestId('reminders-count')).toHaveTextContent('٢ مفعلة من ٤');
    await press('reminder-sleep');
    await press('reminder-time-sleep');
    await press('time-sleep-1320');
    expect(screen.getByTestId('reminders-count')).toHaveTextContent('٣ مفعلة من ٤');
    expect(saved()).toEqual(DEFAULT_ADHKAR_REMINDERS);
    expect(asksBeforeLeaving()).toBe(true);
    await press('reminders-save');
    expect(await screen.findByTestId('reminders-toast')).toBeTruthy();
    expect(saved().on.sleep).toBe(true);
    expect(saved().minutes.sleep).toBe(1320);
    expect(asksBeforeLeaving()).toBe(false);
  });

  it('does not bring the adhan back when notifications were off', async () => {
    useNotificationPrefs.setState({ enabled: false });
    await open();
    await press('reminders-master');
    await press('reminders-save');
    await screen.findByTestId('reminders-toast');
    expect(useNotificationPrefs.getState()).toMatchObject({ enabled: true, kinds: { adhan: false, adhkar: true, sunan: true } });
  });

  it('leaves the adhan alone when it is turned off', async () => {
    await open();
    await press('reminders-master');
    await press('reminders-save');
    await screen.findByTestId('reminders-toast');
    expect(useNotificationPrefs.getState()).toMatchObject({ enabled: true, kinds: { adhan: true, adhkar: false, sunan: false } });
  });

  it('shows a group turned off in the onboarding as off', async () => {
    useNotificationPrefs.getState().setKind('sunan', false);
    await open();
    expect(screen.getByTestId('reminder-kahf').props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId('reminder-morning').props.accessibilityState.checked).toBe(true);
  });

  it('says so when Android blocks notifications', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    (notifee.requestPermission as jest.Mock).mockResolvedValueOnce({ authorizationStatus: 0, android: { alarm: 1 } });
    await open();
    await press('reminder-tasbih');
    await press('reminders-save');
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(screen.queryByTestId('reminders-toast')).toBeNull();
  });

  it('asks for a location when there is none', async () => {
    useLocation.setState({ location: null });
    await open();
    await press('reminders-location');
    expect(mockNavigate).toHaveBeenCalledWith('LocationSettings');
  });
});
