import React from 'react';
import { DeviceEventEmitter, PermissionsAndroid, Platform, Vibration } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { qiblaBearing } from '../../prayer/engine';
import {
  accuracyLevel,
  compassPoint,
  formatDegrees,
  formatKm,
  isFacingQibla,
  smoothHeading,
  unwrapAngle,
} from '../qiblaModel';
import { useQiblaPrefs } from '../qiblaPrefsStore';
import { QiblaScreen } from '../QiblaScreen';
import { COMPASS_EVENT } from '../useCompass';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
    useIsFocused: () => true,
    useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]),
  };
});

const mockCompass = {
  isAvailable: jest.fn(() => true),
  start: jest.fn(),
  stop: jest.fn(),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};
jest.mock('../../../native/NativeNoorCompass', () => ({
  __esModule: true,
  get default() {
    return mockCompass;
  },
}));

const AMMAN = { latitude: 31.9554, longitude: 35.9454 };
const originalOS = Platform.OS;

function emit(heading: number, accuracy = 3, headingAccuracy = 1.2) {
  return act(() => {
    DeviceEventEmitter.emit(COMPASS_EVENT, { heading, accuracy, headingAccuracy });
  });
}

function renderScreen() {
  return render(
    <ThemeProvider>
      <QiblaScreen />
    </ThemeProvider>,
  );
}

describe('qibla model (screen 23)', () => {
  it('names the bearing on a 16-point rose, as the design does for 247°', () => {
    expect(compassPoint(247)).toEqual({ en: 'WSW', ar: 'غرب الجنوب' });
    expect(compassPoint(359)).toEqual({ en: 'N', ar: 'شمال' });
    expect(compassPoint(135)).toEqual({ en: 'SE', ar: 'جنوب شرق' });
    expect(compassPoint(157)).toEqual({ en: 'SSE', ar: 'جنوب الشرق' });
  });

  it('treats ±3° as facing the Qibla, across north too', () => {
    expect(isFacingQibla(247, 244)).toBe(true);
    expect(isFacingQibla(247, 250.5)).toBe(false);
    expect(isFacingQibla(1, 358.5)).toBe(true);
  });

  it('smooths and unwraps along the shorter arc', () => {
    expect(smoothHeading(null, 370)).toBe(10);
    expect(smoothHeading(350, 10, 0.5)).toBeCloseTo(0);
    expect(unwrapAngle(350, 10)).toBe(370);
    expect(unwrapAngle(-5, 350)).toBe(-10);
  });

  it('formats in Arabic-Indic digits', () => {
    expect(formatDegrees(247.4)).toBe('٢٤٧°');
    expect(formatDegrees(359.7)).toBe('٠°');
    expect(formatKm(792.2)).toBe('٧٩٢');
    expect(formatKm(3245)).toBe('٣٬٢٤٥');
    expect(accuracyLevel(3)).toBe('high');
    expect(accuracyLevel(2)).toBe('medium');
    expect(accuracyLevel(0)).toBe('low');
  });
});

describe('Qibla screen (23)', () => {
  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    mockCompass.isAvailable.mockReturnValue(true);
    jest.clearAllMocks();
    useQiblaPrefs.setState({ haptics: true });
    useLocation.getState().setLocation({ ...AMMAN, source: 'gps', cityId: 250441, timeZone: null });
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS });
    jest.restoreAllMocks();
  });

  it('shows the city, distance and bearing from the saved location', async () => {
    await renderScreen();
    await act(async () => {});
    expect(screen.getByTestId('qibla-city')).toHaveTextContent('عمّان');
    expect(screen.getByTestId('qibla-bearing')).toHaveTextContent(formatDegrees(qiblaBearing(AMMAN)));
    expect(screen.getByTestId('qibla-distance').props.children).toMatch(/^[٠-٩٬]+$/);
    expect(screen.getByTestId('qibla-heading')).toHaveTextContent('—');
    expect(screen.getByTestId('qibla-permission-on')).toBeTruthy();
    expect(mockCompass.start).toHaveBeenCalledWith(AMMAN.latitude, AMMAN.longitude);
  });

  it('shows "facing the Qibla" and vibrates once when aligned', async () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    const qibla = qiblaBearing(AMMAN);
    await renderScreen();
    await act(async () => {});

    await emit(qibla + 40);
    expect(screen.queryByTestId('qibla-facing')).toBeNull();
    expect(screen.getByTestId('qibla-accuracy')).toHaveTextContent('دقة عالية (±١°)');

    for (let i = 0; i < 20; i++) {
      await emit(qibla + 1);
    }
    expect(screen.getByTestId('qibla-facing')).toBeTruthy();
    expect(screen.getByTestId('qibla-heading')).toHaveTextContent(formatDegrees(qibla + 1));
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('does not vibrate when haptics are off, and asks for calibration at low accuracy', async () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    await renderScreen();
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('qibla-haptics'));
    expect(useQiblaPrefs.getState().haptics).toBe(false);

    await emit(qiblaBearing(AMMAN), 1, -1);
    expect(screen.getByTestId('qibla-facing')).toBeTruthy();
    expect(screen.getByTestId('qibla-accuracy')).toHaveTextContent('تحتاج إلى معايرة');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('stops the sensor when the screen goes away', async () => {
    const view = await renderScreen();
    await act(async () => {});
    await view.unmount();
    expect(mockCompass.stop).toHaveBeenCalled();
  });

  it('without a compass sensor, keeps the bearing and says so', async () => {
    mockCompass.isAvailable.mockReturnValue(false);
    await renderScreen();
    await act(async () => {});
    expect(screen.getByTestId('qibla-bearing')).toBeTruthy();
    expect(screen.getByTestId('qibla-sensor-note')).toHaveTextContent(/لا يتوفر مستشعر بوصلة/);
    expect(screen.queryByTestId('qibla-haptics')).toBeNull();
    expect(mockCompass.start).not.toHaveBeenCalled();
  });

  it('without a location, offers to set one and hides the compass', async () => {
    useLocation.getState().clear();
    await renderScreen();
    await act(async () => {});
    expect(screen.queryByTestId('qibla-compass')).toBeNull();
    await fireEvent.press(screen.getByTestId('qibla-set-location'));
    expect(mockNavigate).toHaveBeenCalledWith('LocationSettings');
  });

  it('opens the city picker from "اختيار مدينة أخرى"', async () => {
    await renderScreen();
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('qibla-other-city'));
    expect(mockNavigate).toHaveBeenCalledWith('CityPicker');
  });
});
