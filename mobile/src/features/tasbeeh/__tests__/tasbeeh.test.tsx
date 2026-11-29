import React from 'react';
import { Vibration } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useLocation } from '../../location/locationStore';
import { PRESETS, harvestRows, localDayKey, normalizeDhikrText, ringProgress, tapSession } from '../tasbeehModel';
import { todaysTotals, useTasbeeh } from '../tasbeehStore';
import { TasbeehScreen } from '../TasbeehScreen';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]),
  };
});

const mockSound = { load: jest.fn(), playTick: jest.fn(), release: jest.fn() };
jest.mock('../../../native/NativeNoorSound', () => ({
  __esModule: true,
  get default() {
    return mockSound;
  },
}));

const [SUBHAN, ISTIGHFAR, TAHLIL] = PRESETS;
const initial = useTasbeeh.getState();

function resetStore() {
  useTasbeeh.setState({
    ...initial,
    customs: [],
    selectedId: SUBHAN.id,
    sessions: {},
    targets: {},
    harvest: { day: '', totals: {} },
    haptics: true,
    sound: false,
  });
}

describe('tasbeeh model (screen 24)', () => {
  it('starts the next cycle at the target, as in the design', () => {
    expect(tapSession({ count: 31, cycle: 1 }, 33)).toEqual({ session: { count: 32, cycle: 1 }, completedCycle: false });
    expect(tapSession({ count: 32, cycle: 1 }, 33)).toEqual({ session: { count: 0, cycle: 2 }, completedCycle: true });
    expect(tapSession({ count: 5000, cycle: 1 }, 'open')).toEqual({ session: { count: 5001, cycle: 1 }, completedCycle: false });
  });

  it('fills the ring by progress, and fully for an open target', () => {
    expect(ringProgress(32, 100)).toBeCloseTo(0.32);
    expect(ringProgress(0, 'open')).toBe(1);
  });

  it('builds the harvest, largest first, with shares', () => {
    const rows = harvestRows({ [SUBHAN.id]: 300, [ISTIGHFAR.id]: 242, [PRESETS[3].id]: 200, gone: 5 }, PRESETS);
    expect(rows.map(r => [r.label, r.count])).toEqual([
      [SUBHAN.text, 300],
      [ISTIGHFAR.text, 242],
      ['الصلاة على النبي ﷺ', 200],
    ]);
    expect(rows[0].share).toBeCloseTo(300 / 747);
  });

  it('keys the day on the device calendar and tidies custom text', () => {
    expect(localDayKey(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29');
    expect(normalizeDhikrText('  سبحان   الله \n')).toBe('سبحان الله');
  });
});

describe('tasbeeh store', () => {
  beforeEach(resetStore);

  it('keeps each dhikr’s count and target when switching', () => {
    const s = useTasbeeh.getState();
    s.tap();
    s.tap();
    s.select(TAHLIL.id);
    useTasbeeh.getState().tap();
    useTasbeeh.getState().select(SUBHAN.id);
    expect(useTasbeeh.getState().sessions).toEqual({
      [SUBHAN.id]: { count: 2, cycle: 1 },
      [TAHLIL.id]: { count: 1, cycle: 1 },
    });
  });

  it('starts a new harvest on a new day', () => {
    const { tap } = useTasbeeh.getState();
    tap(new Date(2026, 10, 28, 22, 0));
    tap(new Date(2026, 10, 29, 6, 0));
    expect(useTasbeeh.getState().harvest).toEqual({ day: '2026-11-29', totals: { [SUBHAN.id]: 1 } });
    expect(todaysTotals(useTasbeeh.getState().harvest, new Date(2026, 10, 30))).toEqual({});
  });

  it('adds a custom dhikr once and selects it', () => {
    const { addCustom } = useTasbeeh.getState();
    expect(addCustom({ text: '   ', target: 33 })).toBeNull();
    const d = addCustom({ text: 'لا حول ولا قوة إلا بالله', virtue: '', target: 'open' })!;
    expect(d).toMatchObject({ custom: true, target: 'open', virtue: undefined });
    expect(useTasbeeh.getState().selectedId).toBe(d.id);
    expect(addCustom({ text: ' لا حول  ولا قوة إلا بالله', target: 100 })?.id).toBe(d.id);
    expect(useTasbeeh.getState().customs).toHaveLength(1);
  });
});

describe('Tasbeeh screen (24)', () => {
  let vibrate: jest.SpyInstance;
  beforeEach(() => {
    resetStore();
    jest.clearAllMocks();
    useLocation.getState().clear();
    vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
  });
  afterEach(() => vibrate.mockRestore());

  const renderScreen = () =>
    render(
      <ThemeProvider>
        <TasbeehScreen />
      </ThemeProvider>,
    );

  it('shows the presets without virtue lines (D-16), and the default target', async () => {
    await renderScreen();
    for (const p of PRESETS) {
      expect(screen.getByTestId(`dhikr-${p.id}`)).toHaveTextContent(p.text);
    }
    expect(screen.getByTestId('tasbeeh-dhikr')).toHaveTextContent(SUBHAN.text);
    expect(screen.queryByTestId('tasbeeh-virtue')).toBeNull();
    expect(screen.getByTestId('tasbeeh-target')).toHaveTextContent('الهدف: 100');
    expect(screen.getByTestId('tasbeeh-harvest-when')).toHaveTextContent('اليوم');
    expect(mockSound.load).toHaveBeenCalled();
  });

  it('counts taps, vibrates lightly, and completes a cycle at the target', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId(`dhikr-${TAHLIL.id}`));
    expect(screen.getByTestId('tasbeeh-target')).toHaveTextContent('الهدف: 33');
    for (let i = 0; i < 32; i++) {
      await fireEvent.press(screen.getByTestId('tasbeeh-tap'));
    }
    expect(screen.getByTestId('tasbeeh-count')).toHaveTextContent('32');
    expect(vibrate).toHaveBeenLastCalledWith(15);

    await fireEvent.press(screen.getByTestId('tasbeeh-tap'));
    expect(screen.getByTestId('tasbeeh-count')).toHaveTextContent('0');
    expect(screen.getByTestId('tasbeeh-cycle')).toHaveTextContent('2');
    expect(vibrate).toHaveBeenLastCalledWith([0, 30, 40, 50]);
    expect(screen.getByTestId('tasbeeh-total')).toHaveTextContent('٣٣');
    expect(screen.getByTestId(`harvest-${TAHLIL.id}`)).toHaveTextContent(/٣٣$/);
  });

  it('plays the tick only with sound on, and stays silent with haptics off', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('tasbeeh-sound'));
    expect(mockSound.playTick).toHaveBeenCalledTimes(1); // preview when switched on
    await fireEvent.press(screen.getByTestId('tasbeeh-haptics'));
    vibrate.mockClear();
    await fireEvent.press(screen.getByTestId('tasbeeh-tap'));
    expect(mockSound.playTick).toHaveBeenCalledTimes(2);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('changes the target and shows "مفتوح"', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('target-open'));
    expect(screen.getByTestId('tasbeeh-target')).toHaveTextContent('الهدف: مفتوح');
    expect(useTasbeeh.getState().targets[SUBHAN.id]).toBe('open');
  });

  it('asks to confirm before resetting', async () => {
    jest.useFakeTimers();
    try {
      await renderScreen();
      await fireEvent.press(screen.getByTestId('tasbeeh-tap'));
      await fireEvent.press(screen.getByTestId('tasbeeh-reset'));
      expect(screen.getByTestId('tasbeeh-reset')).toHaveTextContent(/تأكيد؟/);
      expect(screen.getByTestId('tasbeeh-count')).toHaveTextContent('1');

      await act(async () => {
        jest.advanceTimersByTime(2500);
      });
      expect(screen.getByTestId('tasbeeh-reset')).toHaveTextContent(/إعادة/);

      await fireEvent.press(screen.getByTestId('tasbeeh-reset'));
      await fireEvent.press(screen.getByTestId('tasbeeh-reset'));
      expect(screen.getByTestId('tasbeeh-count')).toHaveTextContent('0');
      // The day's harvest is not touched by a reset.
      expect(screen.getByTestId('tasbeeh-total')).toHaveTextContent('١');
    } finally {
      jest.useRealTimers();
    }
  });

  it('adds a custom dhikr from the sheet and starts counting it', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('tasbeeh-add'));
    expect(screen.getByTestId('sheet-start')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('sheet-text'), 'لا حول ولا قوة إلا بالله');
    await fireEvent.press(screen.getByTestId('sheet-target-500'));
    await fireEvent.press(screen.getByTestId('sheet-start'));

    expect(screen.getByTestId('tasbeeh-dhikr')).toHaveTextContent('لا حول ولا قوة إلا بالله');
    expect(screen.getByTestId('tasbeeh-virtue')).toHaveTextContent(/ورد شخصي متصل بالله/);
    expect(screen.getByTestId('tasbeeh-target')).toHaveTextContent('الهدف: 500');
    expect(screen.getByTestId('tasbeeh-count')).toHaveTextContent('0');
  });
});
