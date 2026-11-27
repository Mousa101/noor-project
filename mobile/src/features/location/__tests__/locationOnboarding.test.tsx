import React from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { LocationOnboardingScreen } from '../LocationOnboardingScreen';
import { useLocation } from '../locationStore';

const geolocation = require('@react-native-community/geolocation');

// The Jest preset simulates iOS; NOOR is Android first and the service declines on other platforms.
const originalOS = Platform.OS;
beforeAll(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
});
afterAll(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS });
});

async function renderScreen() {
  const handlers = { onDone: jest.fn(), onLater: jest.fn(), onChooseCityManually: jest.fn() };
  await render(
    <ThemeProvider>
      <LocationOnboardingScreen {...handlers} />
    </ThemeProvider>,
  );
  return handlers;
}

describe('screen 32: location onboarding', () => {
  let request: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    useLocation.setState({ location: null });
    request = jest.spyOn(PermissionsAndroid, 'request');
    geolocation.__setNext({ coords: { latitude: 31.96, longitude: 35.94 } });
  });

  afterEach(() => {
    request.mockRestore();
    jest.useRealTimers();
  });

  it('keeps the Qibla slot empty until a location exists (ADR-023)', async () => {
    await renderScreen();
    expect(screen.queryByTestId('qibla-degrees')).toBeNull();
  });

  it('asks for approximate location only, saves the GPS fix locally and finishes', async () => {
    request.mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    const handlers = await renderScreen();

    await fireEvent.press(screen.getByTestId('location-gps'));

    expect(request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
    expect(await screen.findByText('تم تحديد الموقع بنجاح ✓')).toBeTruthy();
    const saved = useLocation.getState().location!;
    expect(saved).toMatchObject({ source: 'gps', latitude: 31.96, longitude: 35.94, cityId: 250441, timeZone: null });
    expect(screen.getByTestId('qibla-degrees')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(2600);
    });
    expect(handlers.onDone).toHaveBeenCalledTimes(1);
  });

  it('shows the design’s settings hint when permission is refused, and saves nothing', async () => {
    request.mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    const handlers = await renderScreen();

    await fireEvent.press(screen.getByTestId('location-gps'));

    expect(request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
    expect(await screen.findByText('يرجى السماح بالوصول من الإعدادات')).toBeTruthy();
    expect(useLocation.getState().location).toBeNull();
    expect(handlers.onDone).not.toHaveBeenCalled();
  });

  it('treats a failed fix like a refusal', async () => {
    request.mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    geolocation.__setNext(new Error('timeout'));
    await renderScreen();

    await fireEvent.press(screen.getByTestId('location-gps'));

    expect(await screen.findByText('يرجى السماح بالوصول من الإعدادات')).toBeTruthy();
    expect(useLocation.getState().location).toBeNull();
  });

  it('saves a popular city with its own time zone', async () => {
    const handlers = await renderScreen();

    await fireEvent.press(screen.getByTestId('popular-city-104515'));

    expect(useLocation.getState().location).toMatchObject({ source: 'manual', cityId: 104515, timeZone: 'Asia/Riyadh' });
    await act(async () => {
      jest.advanceTimersByTime(2600);
    });
    expect(handlers.onDone).toHaveBeenCalled();
  });

  it('routes the manual choice and "later" to their handlers', async () => {
    const handlers = await renderScreen();
    await fireEvent.press(screen.getByTestId('location-manual'));
    await fireEvent.press(screen.getByTestId('location-later'));
    expect(handlers.onChooseCityManually).toHaveBeenCalled();
    expect(handlers.onLater).toHaveBeenCalled();
    expect(useLocation.getState().location).toBeNull();
  });
});
