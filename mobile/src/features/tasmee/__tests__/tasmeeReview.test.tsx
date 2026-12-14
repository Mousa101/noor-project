import React from 'react';
import { AppState, PermissionsAndroid } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import TrackPlayer from 'react-native-track-player';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useAudio } from '../../audio/audioStore';
import { verseIdOf } from '../../quran/quranData';
import { completeAyah, finish, revealWord, revealedWordsOf, startSession, wordsOf } from '../tasmeeModel';
import { useTasmee } from '../tasmeeStore';
import { TasmeeHistoryScreen } from '../TasmeeHistoryScreen';
import { TasmeeReviewScreen } from '../TasmeeReviewScreen';
import { TasmeeSummaryScreen } from '../TasmeeSummaryScreen';
import { useRecordings } from '../review/recordingsStore';

jest.mock('../../../native/NativeNoorRecorder', () => ({
  __esModule: true,
  default: {
    startRecording: jest.fn(),
    stopRecording: jest.fn(),
    cancelRecording: jest.fn(),
    play: jest.fn(),
    stopPlayback: jest.fn(),
    deleteAll: jest.fn(),
  },
}));
const mockRecorder = jest.requireMock('../../../native/NativeNoorRecorder').default as Record<string, jest.Mock>;

const mockNavigate = jest.fn();
let mockParams: unknown;
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate, dispatch: jest.fn(), goBack: jest.fn() }),
    useRoute: () => ({ params: mockParams }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]),
  };
});

const T0 = new Date(2026, 11, 14, 9, 0).getTime();
const AYAH = verseIdOf(67, 5);
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const status = () => screen.getByTestId('tasmee-review-own-status').props.children;
const press = (id: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(id));
  });

/** 67:5 with two words revealed after the first word as a cue, then 67:6 recited. */
function sessionResult() {
  let s = startSession({ surah: 67, from: 5, to: 6, visibility: 'gradual' }, T0, 'r1');
  s = completeAyah(revealWord(revealWord(s, T0), T0), T0);
  return finish(completeAyah(s, T0), T0)!;
}

let appStateChanged: (state: string) => void;

beforeEach(() => {
  jest.clearAllMocks();
  mockRecorder.startRecording.mockResolvedValue(undefined);
  mockRecorder.stopRecording.mockResolvedValue(6_400);
  mockRecorder.play.mockResolvedValue(true);
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    appStateChanged = fn;
    return { remove: jest.fn() };
  }) as never);
  useRecordings.setState({ byVerse: {} });
  useAudio.setState({ reciterId: 'husary', recordingByReciter: {}, drill: null });
  useTasmee.setState({ active: null, results: [sessionResult()] });
  mockParams = { surah: 67, ayah: 5, resultId: 'r1' };
});

describe('which words were revealed', () => {
  it('follow the cue, and are unknown for sessions saved before', () => {
    const r = sessionResult();
    expect(revealedWordsOf(r, 5)).toEqual(wordsOf(67, 5).slice(1, 3));
    expect(revealedWordsOf(r, 6)).toEqual([]);
    expect(revealedWordsOf({ ...r, cues: undefined }, 5)).toEqual([]);
  });
});

describe('ayah review (37)', () => {
  it('shows the ayah and the revealed words, and judges nothing', async () => {
    await wrap(<TasmeeReviewScreen />);
    expect(screen.getByText('سورة الملك • الآية ٥')).toBeTruthy();
    expect(screen.getByTestId('tasmee-review-words').props.children).toBe(wordsOf(67, 5).slice(1, 3).join(' '));
    expect(screen.queryByText('ما تم تلاوته')).toBeNull();
    expect(screen.queryByText('كلمة غير مطابقة')).toBeNull();
  });

  it('has no note for an ayah recited without help', async () => {
    mockParams = { surah: 67, ayah: 6, resultId: 'r1' };
    await wrap(<TasmeeReviewScreen />);
    expect(screen.queryByTestId('tasmee-review-note')).toBeNull();
  });

  it('records only when asked, keeps the recording and plays it back', async () => {
    await wrap(<TasmeeReviewScreen />);
    expect(status()).toBe('لم تسجّل هذه الآية بعد');
    expect(mockRecorder.startRecording).not.toHaveBeenCalled();

    await press('tasmee-review-record');
    expect(TrackPlayer.pause).toHaveBeenCalled();
    expect(mockRecorder.startRecording).toHaveBeenCalledWith(AYAH);
    expect(screen.getByText('جاري تسجيل تلاوتك... اضغط للإيقاف')).toBeTruthy();
    await press('tasmee-review-record');
    expect(useRecordings.getState().byVerse[AYAH].durationMs).toBe(6_400);
    expect(status()).toBe('المدة: ٠٠:٠٦');

    let ended: (finished: boolean) => void = () => undefined;
    mockRecorder.play.mockReturnValue(new Promise(resolve => (ended = resolve)));
    await press('tasmee-review-own');
    expect(mockRecorder.play).toHaveBeenCalledWith(AYAH);
    expect(status()).toBe('جاري تشغيل تسجيلك...');
    await act(async () => ended(true));
    expect(status()).toBe('المدة: ٠٠:٠٦');
  });

  it('says why when the microphone is refused', async () => {
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-record');
    expect(mockRecorder.startRecording).not.toHaveBeenCalled();
    expect(screen.getByTestId('tasmee-review-foot')).toHaveTextContent('يحتاج التسجيل إلى إذن الميكروفون.');
  });

  it('keeps the earlier recording when the new one is too short', async () => {
    useRecordings.getState().saved(AYAH, 9_000);
    mockRecorder.stopRecording.mockRejectedValue(Object.assign(new Error('short'), { code: 'empty' }));
    await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-record');
    await press('tasmee-review-record');
    expect(status()).toBe('المدة: ٠٠:٠٩');
    expect(screen.getByTestId('tasmee-review-foot')).toHaveTextContent('التسجيل قصير جداً، فلم يُحفظ.');
  });

  it('ends and keeps the recording when the app is left', async () => {
    await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-record');
    await act(async () => appStateChanged('background'));
    expect(mockRecorder.stopRecording).toHaveBeenCalledTimes(1);
    expect(useRecordings.getState().byVerse[AYAH]).toBeTruthy();
  });

  it('does not leave the microphone open when the screen closes while it is starting', async () => {
    let opened: () => void = () => undefined;
    mockRecorder.startRecording.mockReturnValue(new Promise<void>(resolve => (opened = resolve)));
    const view = await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-record');
    await act(async () => view.unmount());
    await act(async () => opened());
    expect(mockRecorder.cancelRecording).toHaveBeenCalledTimes(1);
  });

  it('forgets a recording whose file is gone', async () => {
    useRecordings.getState().saved(AYAH, 9_000);
    mockRecorder.play.mockRejectedValue(Object.assign(new Error('gone'), { code: 'missing' }));
    await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-own');
    expect(status()).toBe('لم تسجّل هذه الآية بعد');
  });

  it('plays the ayah once with the chosen reciter or al-Husary', async () => {
    useAudio.setState({ reciterId: 'muaiqly' });
    await wrap(<TasmeeReviewScreen />);
    await press('tasmee-review-listen');
    expect(useAudio.getState().nowPlaying).toEqual({ recordingId: 'muaiqly-murattal', surah: 67 });
    expect(useAudio.getState().drill).toEqual({ from: AYAH, to: AYAH, times: 1, passes: 0 });
    await press('tasmee-review-reciter-husary');
    expect(useAudio.getState().drill).toBeNull();
    await press('tasmee-review-listen');
    expect(useAudio.getState().nowPlaying?.recordingId).toBe('husary-murattal');
    expect(useAudio.getState().reciterId).toBe('muaiqly');
  });
});

describe('ways into 37', () => {
  it('opens from the summary (38) at the first ayah to review', async () => {
    mockParams = { resultId: 'r1' };
    await wrap(<TasmeeSummaryScreen />);
    await press('tasmee-review-verses');
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeReview', { surah: 67, ayah: 5, resultId: 'r1' });
  });

  it("opens from an ayah in the history's sheet (40)", async () => {
    await wrap(<TasmeeHistoryScreen />);
    await press('tasmee-history-r1');
    await press('tasmee-note-5');
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeReview', { surah: 67, ayah: 5, resultId: 'r1' });
  });
});

describe('deleting recordings', () => {
  it('removes every file and entry', () => {
    useRecordings.getState().saved(AYAH, 9_000);
    useRecordings.getState().removeAll();
    expect(mockRecorder.deleteAll).toHaveBeenCalled();
    expect(useRecordings.getState().byVerse).toEqual({});
  });
});
