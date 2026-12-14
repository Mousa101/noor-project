import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { useNotificationPrefs } from '../../notifications/notificationPrefsStore';
import { DEFAULT_PRAYER_SETTINGS } from '../../prayer/engine';
import {
  arabicDigits,
  formatClock,
  formatCountdown,
  formatDates,
  homePrayerModel,
} from '../homeModel';
import { HomeScreen } from '../HomeScreen';

// Shorts are tested in homeSections.test.
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const AMMAN = { latitude: 31.9554, longitude: 35.9454 };
const ZONE = 'Asia/Amman';
const settings = { ...DEFAULT_PRAYER_SETTINGS };

describe('home model (screen 01 next-prayer card)', () => {
  it('marks passed prayers, the next one and the rest of the day', () => {
    // 27 Nov 2026, 13:00 in Amman (UTC+3): after Dhuhr, before Asr.
    const m = homePrayerModel(
      AMMAN,
      settings,
      new Date('2026-11-27T10:00:00Z'),
      ZONE,
    );
    expect(m.chips.map(c => c.state)).toEqual([
      'passed',
      'passed',
      'next',
      'upcoming',
      'upcoming',
    ]);
    expect(m.next.prayer).toBe('asr');
    expect(m.next.isTomorrow).toBe(false);
    expect(m.remainingToday).toBe(3);
    expect(m.elapsed).toBeGreaterThan(0);
    expect(m.elapsed).toBeLessThan(1);
    expect(m.countdown.totalSeconds).toBe(
      Math.floor(
        (m.next.time.getTime() - Date.parse('2026-11-27T10:00:00Z')) / 1000,
      ),
    );
  });

  it('after Isha, points at tomorrow’s Fajr with all of today passed', () => {
    const m = homePrayerModel(
      AMMAN,
      settings,
      new Date('2026-11-27T20:30:00Z'),
      ZONE,
    );
    expect(m.chips.every(c => c.state === 'passed')).toBe(true);
    expect(m.next).toMatchObject({ prayer: 'fajr', isTomorrow: true });
    expect(m.remainingToday).toBe(0);
  });

  it('before Fajr, measures the wait from last night’s Isha', () => {
    const m = homePrayerModel(
      AMMAN,
      settings,
      new Date('2026-11-27T01:00:00Z'),
      ZONE,
    );
    expect(m.next.prayer).toBe('fajr');
    expect(m.chips[0].state).toBe('next');
    expect(m.remainingToday).toBe(5);
    expect(m.elapsed).toBeGreaterThan(0.3);
  });

  it('formats in Arabic-Indic digits as in the design', () => {
    expect(arabicDigits('242')).toBe('٢٤٢');
    expect(
      formatCountdown({
        hours: 0,
        minutes: 42,
        seconds: 18,
        totalSeconds: 2538,
      }),
    ).toEqual({
      value: '٤٢:١٨',
      unit: 'minutes',
    });
    expect(
      formatCountdown({
        hours: 3,
        minutes: 21,
        seconds: 5,
        totalSeconds: 12065,
      }),
    ).toEqual({
      value: '٠٣:٢١',
      unit: 'hours',
    });
    const asr = new Date('2026-11-27T12:25:00Z'); // 15:25 in Amman
    expect(formatClock(asr, ZONE)).toBe('٠٣:٢٥ م');
    expect(formatClock(asr, ZONE, false)).toBe('٠٣:٢٥');
    expect(formatDates({ year: 2026, month: 11, day: 27 }, 0)).toEqual({
      hijri: '١٧ جمادى الآخرة ١٤٤٨ هـ',
      gregorian: '٢٧ نوفمبر ٢٠٢٦ م',
    });
  });
});

describe('screen 01: home', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    mockNavigate.mockClear();
    useNotificationPrefs.setState({
      enabled: true,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
    });
  });
  afterEach(() => jest.useRealTimers());

  const renderHome = () =>
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
        <HomeScreen />
      </ThemeProvider>
      </QueryClientProvider>,
    );

  it('shows the next prayer, the chips, the adhan badge and the Qibla bearing', async () => {
    useLocation
      .getState()
      .setLocation({ ...AMMAN, source: 'gps', cityId: 250441, timeZone: ZONE });
    await renderHome();

    expect(screen.getByTestId('home-next-name')).toHaveTextContent(
      'صلاة العصر',
    );
    expect(screen.getByText('أذان مفعّل')).toBeTruthy();
    expect(screen.getByTestId('home-alert-count')).toHaveTextContent('٣');
    expect(
      screen.getByTestId('chip-asr').props.accessibilityState.selected,
    ).toBe(true);
    expect(screen.getByText(/عمّان|عمان/)).toBeTruthy();
    expect(screen.getByTestId('tile-qibla').props.accessibilityLabel).toMatch(
      /^القبلة [٠-٩]+°$/,
    );
  });

  it('counts down every second', async () => {
    useLocation
      .getState()
      .setLocation({ ...AMMAN, source: 'gps', cityId: 250441, timeZone: ZONE });
    await renderHome();
    const before = screen.getByTestId('home-countdown');
    const text = (node: typeof before) => JSON.stringify(node.children);
    const first = text(before);
    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    expect(text(screen.getByTestId('home-countdown'))).not.toBe(first);
  });

  it('hides the adhan badge when adhan alerts are off', async () => {
    useLocation
      .getState()
      .setLocation({ ...AMMAN, source: 'gps', cityId: 250441, timeZone: ZONE });
    useNotificationPrefs.setState({ enabled: false });
    await renderHome();
    expect(screen.queryByText('أذان مفعّل')).toBeNull();
    expect(screen.queryByTestId('home-alert-count')).toBeNull();
  });

  it('asks for a location when none is saved', async () => {
    useLocation.getState().clear();
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-set-location'));
    expect(mockNavigate).toHaveBeenCalledWith('LocationSettings');
  });
});
