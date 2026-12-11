import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import TrackPlayer from 'react-native-track-player';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { afterDrillAyah } from '../../audio/audioModel';
import { currentRecordingId, useAudio } from '../../audio/audioStore';
import { __resetPlayerController, onActiveTrackChanged, onQueueEnded, playDrill, playSurah, setDrillTimes, stopDrill } from '../../audio/playerController';
import { splitBasmala, surah, verseIdOf } from '../../quran/quranData';
import { repeatUnits } from '../tasmeeRepeat';
import { useTasmee } from '../tasmeeStore';
import { TasmeeHubScreen } from '../TasmeeHubScreen';
import { TasmeeRangeScreen } from '../TasmeeRangeScreen';
import { TasmeeRepeatScreen } from '../TasmeeRepeatScreen';
import { TasmeeSetupScreen } from '../TasmeeSetupScreen';

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
let mockParams: object | undefined;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: mockDispatch, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams }),
}));

type MockPlayer = typeof TrackPlayer & { __state: { queue: { id: string }[]; index?: number; playing: boolean }; __reset: () => void };
const player = TrackPlayer as MockPlayer;
const audioInitial = useAudio.getState();
const tasmeeInitial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const husary = () => currentRecordingId({ reciterId: 'husary', recordingByReciter: {} })!;

beforeEach(() => {
  player.__reset();
  __resetPlayerController();
  jest.clearAllMocks();
  mockParams = undefined;
  useAudio.setState({ ...audioInitial, reciterId: 'husary', recordingByReciter: {}, history: [], repeatAyah: 1, range: null, sleep: null, nowPlaying: null, drill: null });
  useTasmee.setState({ ...tasmeeInitial, active: null, results: [], lastSetup: null, lastRepeat: null, repeatChoice: 5, customTimes: 7 });
});

/** The active ayah ends by itself and the next one starts. */
async function naturalAdvance(fromIndex: number) {
  const queue = player.__state.queue;
  player.__state.index = fromIndex + 1;
  await onActiveTrackChanged({
    lastIndex: fromIndex,
    lastTrack: queue[fromIndex] as never,
    lastPosition: 5,
    index: fromIndex + 1,
    track: queue[fromIndex + 1] as never,
  });
}

describe('repetition model', () => {
  it('plays on inside the unit, loops at its end, and stops after the last pass', () => {
    const drill = { from: 10, to: 12, times: 3, passes: 0 };
    expect(afterDrillAyah(10, drill)).toEqual({ action: 'continue' });
    expect(afterDrillAyah(12, drill)).toEqual({ action: 'jump', verseId: 10, passes: 1 });
    expect(afterDrillAyah(12, { ...drill, passes: 2 })).toEqual({ action: 'done', passes: 3 });
  });

  it('cycles through the whole range, then each ayah', () => {
    expect(repeatUnits(1, 3)).toEqual([
      { from: 1, to: 3 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
      { from: 3, to: 3 },
    ]);
    expect(repeatUnits(5, 5)).toEqual([{ from: 5, to: 5 }]);
  });
});

describe('repetition drill in the player', () => {
  it('plays a range the chosen number of times, ignoring repeat-ayah, then pauses at its start', async () => {
    useAudio.setState({ repeatAyah: 3 });
    await playDrill(husary(), 78, 1, 3, 2);
    expect(useAudio.getState().drill).toEqual({ from: verseIdOf(78, 1), to: verseIdOf(78, 3), times: 2, passes: 0 });
    expect(player.__state.index).toBe(0);

    await naturalAdvance(0);
    await naturalAdvance(1);
    expect(player.__state.index).toBe(2);
    await naturalAdvance(2);
    expect(useAudio.getState().drill!.passes).toBe(1);
    expect(player.__state.index).toBe(0);
    expect(player.__state.playing).toBe(true);

    await naturalAdvance(0);
    await naturalAdvance(1);
    await naturalAdvance(2);
    expect(useAudio.getState().drill!.passes).toBe(2);
    expect(player.__state.index).toBe(0);
    expect(player.__state.playing).toBe(false);
  });

  it("repeats the surah's last ayah from the end of the queue", async () => {
    await playDrill(husary(), 1, 7, 7, 2);
    expect(player.__state.index).toBe(6);
    await onQueueEnded();
    expect(useAudio.getState().drill!.passes).toBe(1);
    expect(player.__state.index).toBe(6);
    expect(player.__state.playing).toBe(true);
    await onQueueEnded();
    expect(useAudio.getState().drill!.passes).toBe(2);
    expect(player.__state.playing).toBe(false);
  });

  it('changes the count mid-drill, stops on demand, and ends when other playback starts', async () => {
    await playDrill(husary(), 78, 1, 1, 5);
    setDrillTimes(1);
    await naturalAdvance(0);
    expect(useAudio.getState().drill!.passes).toBe(1);
    expect(player.__state.playing).toBe(false);

    await playDrill(husary(), 78, 1, 1, 5);
    await stopDrill();
    expect(useAudio.getState().drill).toBeNull();
    expect(player.__state.playing).toBe(false);

    await playDrill(husary(), 78, 1, 1, 5);
    await playSurah(husary(), 18);
    expect(useAudio.getState().drill).toBeNull();
  });
});

describe('repetition screens', () => {
  it('hub: chooses a range first', async () => {
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mode-repeat'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRange', { purpose: 'repeat' });
  });

  it('hub: reopens the last range', async () => {
    useTasmee.setState({ lastRepeat: { surah: 78, from: 1, to: 3 } });
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mode-repeat'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRepeat');
  });

  it('34 chooses a surah for the repetition mode', async () => {
    mockParams = { purpose: 'repeat' };
    await wrap(<TasmeeRangeScreen />);
    await fireEvent.changeText(screen.getByTestId('tasmee-range-search'), '78');
    await fireEvent.press(screen.getByTestId('tasmee-surah-78'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeSetup', { surah: 78, purpose: 'repeat' });
  });

  it('35 sets the range and goes back to the repetition screen', async () => {
    mockParams = { surah: 78, purpose: 'repeat' };
    await wrap(<TasmeeSetupScreen />);
    expect(screen.queryByTestId('tasmee-visibility-hidden')).toBeNull();
    expect(screen.getByText('ابدأ التكرار')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tasmee-to-minus'));
    await fireEvent.press(screen.getByTestId('tasmee-start'));
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'POP_TO', payload: expect.objectContaining({ name: 'TasmeeRepeat', params: { surah: 78, from: 1, to: 39 } }) }));
    expect(useTasmee.getState().active).toBeNull();
  });

  it('39: shows the range, moves between units, hides the text and sets the count', async () => {
    mockParams = { surah: 78, from: 1, to: 3 };
    await wrap(<TasmeeRepeatScreen />);
    expect(useTasmee.getState().lastRepeat).toEqual({ surah: 78, from: 1, to: 3 });
    expect(screen.getByText(`سورة ${surah(78).nameArabic} • الآية ١ – ٣`)).toBeTruthy();
    expect(screen.getByTestId('tasmee-repeat-badge').props.children).toBe('الآيات ١ – ٣');
    expect(screen.getByText(splitBasmala(verseIdOf(78, 2)).rest, { exact: false })).toBeTruthy();
    expect(screen.getByTestId('tasmee-repeat-counter').props.children).toBe('التكرار ٠ من ٥');

    await fireEvent.press(screen.getByTestId('tasmee-repeat-next'));
    expect(screen.getByTestId('tasmee-repeat-badge').props.children).toBe('الآية ١');
    await fireEvent.press(screen.getByTestId('tasmee-repeat-prev'));
    expect(screen.getByTestId('tasmee-repeat-badge').props.children).toBe('الآيات ١ – ٣');
    await fireEvent.press(screen.getByTestId('tasmee-repeat-range'));
    await fireEvent.press(screen.getByTestId('tasmee-repeat-preset-one'));
    expect(screen.getByTestId('tasmee-repeat-badge').props.children).toBe('الآية ١');

    await fireEvent.press(screen.getByTestId('tasmee-repeat-hide'));
    expect(screen.getByTestId('tasmee-repeat-hidden')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-repeat-text')).toBeNull();

    await fireEvent.press(screen.getByTestId('tasmee-repeat-times-custom'));
    expect(screen.getByTestId('tasmee-custom-value').props.children).toBe('٧');
    await fireEvent.press(screen.getByTestId('tasmee-custom-plus'));
    expect(screen.getByTestId('tasmee-repeat-counter').props.children).toBe('التكرار ٠ من ٨');

    await fireEvent.press(screen.getByTestId('tasmee-repeat-change'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRange', { purpose: 'repeat' });
  });

  it('39: plays the unit with the chosen reciter and counts the passes', async () => {
    mockParams = { surah: 78, from: 1, to: 2 };
    await wrap(<TasmeeRepeatScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-repeat-times-3'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-repeat-play'));
    });
    expect(useAudio.getState().drill).toEqual({ from: verseIdOf(78, 1), to: verseIdOf(78, 2), times: 3, passes: 0 });
    await act(async () => {
      await naturalAdvance(0);
      await naturalAdvance(1);
    });
    expect(screen.getByTestId('tasmee-repeat-counter').props.children).toBe('التكرار ١ من ٣');
  });

  it('39: sends the user to the reciters when the chosen one has no recording', async () => {
    useAudio.setState({ reciterId: 'shashai' });
    mockParams = { surah: 78, from: 1, to: 2 };
    await wrap(<TasmeeRepeatScreen />);
    expect(screen.getByTestId('tasmee-repeat-status').props.children).toBe('لا يتوفر تسجيل لهذا القارئ، اختر قارئاً آخر');
    await fireEvent.press(screen.getByTestId('tasmee-repeat-play'));
    expect(mockNavigate).toHaveBeenCalledWith('Reciters');
    expect(useAudio.getState().drill).toBeNull();
  });
});
