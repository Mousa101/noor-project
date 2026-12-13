import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App, { MIN_SPLASH_MS } from '../App';
import { useOnboarding } from '../../features/onboarding/onboardingStore';
import { useSession } from '../../features/auth/sessionStore';
import { useLocation } from '../../features/location/locationStore';

describe('first launch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useOnboarding.setState({ completed: false, locationStepDone: false, notificationStepDone: false });
    useLocation.setState({ location: null });
    useSession.setState({ status: 'restoring', user: null, accessToken: null, refreshToken: null });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function launch() {
    await render(<App />);
    expect(screen.getByTestId('splash-screen')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(MIN_SPLASH_MS);
    });
  }

  it('lets a guest reach the main tabs without an account (ADR-004)', async () => {
    await launch();

    await fireEvent.press(await screen.findByTestId('welcome-guest'));

    // Screen 32 comes next; location can be postponed.
    await fireEvent.press(await screen.findByTestId('location-later'));
    // Then screen 30; notifications can be skipped too.
    await fireEvent.press(await screen.findByTestId('notifications-skip'));

    expect(await screen.findByTestId('tab-Home')).toBeTruthy();
    expect(useLocation.getState().location).toBeNull();
    expect(useSession.getState().status).toBe('guest');
    expect(useOnboarding.getState().completed).toBe(true);
  });

  it('opens the shorts feed with one touch on its tab (ADR-043)', async () => {
    await launch();
    await fireEvent.press(await screen.findByTestId('welcome-guest'));
    await fireEvent.press(await screen.findByTestId('location-later'));
    await fireEvent.press(await screen.findByTestId('notifications-skip'));

    await fireEvent.press(await screen.findByTestId('tab-Shorts'));

    expect(await screen.findByTestId('shorts-feed')).toBeTruthy();
  });

  it('walks the welcome steps to the sign-in screen, which also offers guest access', async () => {
    await launch();

    for (let i = 0; i < 3; i++) {
      await fireEvent.press(await screen.findByTestId('welcome-continue'));
    }

    expect(await screen.findByTestId('auth-screen')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('auth-guest'));
    // Leaving a two-screen stack runs the native-stack transition on timers.
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(await screen.findByTestId('location-onboarding-screen')).toBeTruthy();
  });

  it('validates the sign-in form before calling the API', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    await launch();
    await fireEvent.press(await screen.findByTestId('welcome-continue'));
    await fireEvent.press(await screen.findByTestId('welcome-continue'));
    await fireEvent.press(await screen.findByTestId('welcome-continue'));

    await fireEvent.press(await screen.findByTestId('auth-submit'));

    expect(await screen.findByText('أدخل بريداً إلكترونياً صحيحاً.')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('hides sign-in methods that are not available in v1 (D-20)', async () => {
    await launch();
    for (let i = 0; i < 3; i++) {
      await fireEvent.press(await screen.findByTestId('welcome-continue'));
    }

    await screen.findByTestId('auth-screen');
    expect(screen.queryByText('Apple')).toBeNull();
    expect(screen.queryByText('Google')).toBeNull();
    expect(screen.queryByText('نسيت كلمة المرور؟')).toBeNull();
  });
});
