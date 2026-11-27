import React from 'react';
import notifee, {
  AndroidNotificationSetting,
  AuthorizationStatus,
} from '@notifee/react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { NotificationsOnboardingScreen } from '../NotificationsOnboardingScreen';
import { useNotificationPrefs } from '../notificationPrefsStore';

const mock = notifee as unknown as {
  __reset: () => void;
  __setSettings: (s: unknown) => void;
};

async function renderScreen() {
  const onDone = jest.fn();
  await render(
    <ThemeProvider>
      <NotificationsOnboardingScreen onDone={onDone} />
    </ThemeProvider>,
  );
  return onDone;
}

describe('screen 30: notifications onboarding', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mock.__reset();
    useNotificationPrefs.setState({
      enabled: false,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
    });
  });

  afterEach(() => jest.useRealTimers());

  it('shows the four designed toggles, all on', async () => {
    await renderScreen();
    for (const kind of ['adhan', 'adhkar', 'wird', 'sunan']) {
      expect(
        screen.getByTestId(`toggle-${kind}`).props.accessibilityState.checked,
      ).toBe(true);
    }
  });

  it('enables notifications and shows the design’s success state', async () => {
    const onDone = await renderScreen();

    await fireEvent.press(screen.getByTestId('notifications-enable'));

    expect(notifee.requestPermission).toHaveBeenCalled();
    expect(useNotificationPrefs.getState().enabled).toBe(true);
    expect(await screen.findByText('تم تفعيل أوقات الطاعات')).toBeTruthy();
    expect(notifee.openAlarmPermissionSettings).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1600);
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('sends the user to "Alarms & reminders" when exact alarms are not allowed', async () => {
    mock.__setSettings({
      authorizationStatus: AuthorizationStatus.AUTHORIZED,
      android: { alarm: AndroidNotificationSetting.DISABLED },
    });
    await renderScreen();

    await fireEvent.press(screen.getByTestId('notifications-enable'));

    expect(notifee.openAlarmPermissionSettings).toHaveBeenCalled();
    expect(useNotificationPrefs.getState().enabled).toBe(true);
  });

  it('stays put when notification permission is refused', async () => {
    mock.__setSettings({
      authorizationStatus: AuthorizationStatus.DENIED,
      android: { alarm: AndroidNotificationSetting.ENABLED },
    });
    const onDone = await renderScreen();

    await fireEvent.press(screen.getByTestId('notifications-enable'));

    expect(useNotificationPrefs.getState().enabled).toBe(false);
    expect(await screen.findByText('تفعيل التنبيهات المباركة')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('saves toggle changes and lets the user continue without notifications', async () => {
    const onDone = await renderScreen();
    await fireEvent.press(screen.getByTestId('toggle-adhkar'));
    expect(useNotificationPrefs.getState().kinds.adhkar).toBe(false);

    await fireEvent.press(screen.getByTestId('notifications-skip'));
    expect(useNotificationPrefs.getState().enabled).toBe(false);
    expect(onDone).toHaveBeenCalled();
  });
});
