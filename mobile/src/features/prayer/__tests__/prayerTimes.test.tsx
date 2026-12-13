import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { useNotificationPrefs } from '../../notifications/notificationPrefsStore';
import { formatClock } from '../../home/homeModel';
import { DEFAULT_PRAYER_SETTINGS, prayerTimesForDate } from '../engine';
import { usePrayerSettings } from '../prayerSettingsStore';
import { PrayerTimesScreen } from '../PrayerTimesScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

const AMMAN = { latitude: 31.9554, longitude: 35.9454 };
// Friday 11 Dec 2026, 10:00 in Amman: after Fajr, before the Friday prayer.
const NOW = new Date(Date.UTC(2026, 11, 11, 7, 0));

const open = () =>
  render(
    <ThemeProvider>
      <PrayerTimesScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  usePrayerSettings.setState({ ...DEFAULT_PRAYER_SETTINGS, hijriOffsetDays: 0 });
  useLocation.setState({ location: { ...AMMAN, source: 'gps', cityId: 250441, timeZone: 'Asia/Amman', savedAt: '' } });
  useNotificationPrefs.setState({ enabled: true, kinds: { adhan: true, adhkar: true, wird: true, sunan: true }, muted: [], before: false, iqamah: false });
});
afterEach(() => jest.useRealTimers());

describe('prayer times (03)', () => {
  it("shows the next prayer and the engine's times, naming the Friday prayer", async () => {
    await open();
    expect(screen.getByTestId('prayer-next')).toHaveTextContent('الجمعة');
    const { times } = prayerTimesForDate(AMMAN, { year: 2026, month: 12, day: 11 }, DEFAULT_PRAYER_SETTINGS);
    expect(screen.getByTestId('prayer-time-isha')).toHaveTextContent(formatClock(times.isha, 'Asia/Amman'));
  });

  it('silences one prayer and turns the reminders on', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('prayer-adhan-fajr'));
    expect(useNotificationPrefs.getState().muted).toEqual(['fajr']);
    await fireEvent.press(screen.getByTestId('prayer-adhan-fajr'));
    expect(useNotificationPrefs.getState().muted).toEqual([]);
    await fireEvent.press(screen.getByTestId('prayer-before'));
    await fireEvent.press(screen.getByTestId('prayer-iqamah'));
    expect(useNotificationPrefs.getState()).toMatchObject({ before: true, iqamah: true });
  });

  it('leads to the settings when the adhan is off altogether', async () => {
    useNotificationPrefs.setState({ enabled: false });
    await open();
    await fireEvent.press(screen.getByTestId('prayer-adhan-fajr'));
    expect(mockNavigate).toHaveBeenCalledWith('Settings');
    expect(useNotificationPrefs.getState().muted).toEqual([]);
    expect(screen.getByTestId('prayer-enable-adhan')).toBeTruthy();
  });

  it('lists the week and the month', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('prayer-tab-week'));
    expect(screen.getByTestId('prayer-table-7').children).toHaveLength(8);
    await fireEvent.press(screen.getByTestId('prayer-tab-month'));
    expect(screen.getByTestId('prayer-table-30').children).toHaveLength(31);
  });

  it('asks for a location when there is none', async () => {
    useLocation.setState({ location: null });
    await open();
    await fireEvent.press(screen.getByTestId('prayer-set-location'));
    expect(mockNavigate).toHaveBeenCalledWith('LocationSettings');
  });
});
