import React from 'react';
import { Alert } from 'react-native';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import i18n from '../../../shared/i18n/i18n';
import { usePreferences } from '../../../shared/preferences/preferencesStore';
import { useLocation } from '../../location/locationStore';
import { useNotificationPrefs } from '../../notifications/notificationPrefsStore';
import { CALCULATION_METHODS } from '../../prayer/engine';
import { usePrayerSettings } from '../../prayer/prayerSettingsStore';
import { useQuran } from '../../quran/quranStore';
import { SettingsScreen } from '../SettingsScreen';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
const mockPermissions = jest.fn();
jest.mock('../../notifications/adhanScheduler', () => ({
  requestAdhanPermissions: () => mockPermissions(),
  openExactAlarmSettings: jest.fn(async () => undefined),
}));

const open = () =>
  render(
    <ThemeProvider>
      <SettingsScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockPermissions.mockResolvedValue({ notifications: true, exactAlarms: true });
  usePreferences.setState({ theme: 'auto' });
  useQuran.setState({ fontStep: 1 });
  usePrayerSettings.setState({ method: 'MuslimWorldLeague', madhab: 'shafi' });
  useNotificationPrefs.setState({ enabled: false, kinds: { adhan: true, adhkar: true, wird: true, sunan: true } });
  useLocation.setState({ location: { latitude: 31.95, longitude: 35.93, source: 'manual', cityId: null, timeZone: 'Asia/Amman', savedAt: '' } });
});

describe('settings (26)', () => {
  it('changes the theme and the size of the Quran text', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('settings-theme-dark'));
    expect(usePreferences.getState().theme).toBe('dark');
    await fireEvent.press(screen.getByTestId('settings-font-3'));
    expect(useQuran.getState().fontStep).toBe(3);
  });

  it('chooses the prayer method, with the times it gives here', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('settings-method'));
    expect(screen.getByTestId('method-Singapore')).toHaveTextContent(/الفجر/);
    expect(screen.getByTestId('method-Singapore').props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByTestId('method-Egyptian'));
    expect(usePrayerSettings.getState().method).toBe('Egyptian');
    await fireEvent.press(screen.getByTestId('settings-sheet-close'));
    await fireEvent.press(screen.getByTestId('settings-madhab'));
    await fireEvent.press(screen.getByTestId('madhab-hanafi'));
    expect(usePrayerSettings.getState().madhab).toBe('hanafi');
  });

  it('names every method in Arabic', () => {
    for (const id of CALCULATION_METHODS) {
      expect(i18n.exists(`settings.method_${id}`)).toBe(true);
    }
  });

  it('turns the adhan on only when Android allows notifications', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockPermissions.mockResolvedValue({ notifications: false, exactAlarms: false });
    await open();
    await fireEvent.press(screen.getByTestId('settings-adhan-toggle'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(useNotificationPrefs.getState().enabled).toBe(false);
    mockPermissions.mockResolvedValue({ notifications: true, exactAlarms: true });
    await fireEvent.press(screen.getByTestId('settings-adhan-toggle'));
    await waitFor(() => expect(useNotificationPrefs.getState().enabled).toBe(true));
  });

  it('asks before clearing, finds settings by their words, and shows the Tanzil notice', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(screen.getByTestId('settings-clear-cache'));
    expect(alert).toHaveBeenCalled();
    expect(screen.queryByTestId('settings-toast')).toBeNull();
    await fireEvent.press(screen.getByTestId('settings-sources'));
    expect(screen.getByTestId('settings-tanzil-notice')).toHaveTextContent(/Tanzil/);
    await fireEvent.press(screen.getByTestId('settings-sheet-close'));
    await fireEvent.changeText(screen.getByTestId('settings-search'), 'العصر');
    expect(screen.getByTestId('settings-madhab')).toBeTruthy();
    expect(screen.queryByTestId('settings-section-general')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('settings-search'), 'zzz');
    expect(screen.getByTestId('settings-empty')).toBeTruthy();
  });
});
