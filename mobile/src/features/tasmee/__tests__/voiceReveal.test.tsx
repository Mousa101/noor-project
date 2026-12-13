import React from 'react';
import { DeviceEventEmitter, PermissionsAndroid } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { initWhisper } from 'whisper.rn/index';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { wordsOf } from '../tasmeeModel';
import type { SessionResult } from '../tasmeeModel';
import { useTasmee } from '../tasmeeStore';
import { TasmeeRandomScreen } from '../TasmeeRandomScreen';
import { TasmeeSessionScreen } from '../TasmeeSessionScreen';
import { RECITATION_MODEL, useRecitationModel } from '../voice/recitationModel';

jest.mock('../../../native/NativeNoorRecitation', () => ({
  __esModule: true,
  default: {
    modelPath: jest.fn((name: string) => `/data/models/${name}`),
    modelReady: jest.fn(() => false),
    downloadModel: jest.fn(async () => '/data/models/model.bin'),
    cancelDownload: jest.fn(),
    deleteModel: jest.fn(),
    startCapture: jest.fn(async () => undefined),
    stopCapture: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));
const mockNative = jest.requireMock('../../../native/NativeNoorRecitation').default as {
  modelReady: jest.Mock;
  downloadModel: jest.Mock;
  startCapture: jest.Mock;
  stopCapture: jest.Mock;
};

const mockDispatch = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: jest.fn(), dispatch: mockDispatch, goBack: jest.fn() }),
    useRoute: () => ({ params: undefined }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]),
  };
});

const initial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
/** A quarter second of PCM (4000 zero samples) as base64. */
const QUARTER = 'A'.repeat(Math.ceil((4000 * 2 * 4) / 3 / 4) * 4);

/**
 * The model "hears" this text for every transcription. The app loads the model once per process, so the fake
 * context reads the text at call time.
 */
let heard = '';
function hear(text: string) {
  heard = text;
  (initWhisper as jest.Mock).mockResolvedValue({
    transcribeData: jest.fn(() => ({ stop: jest.fn(), promise: Promise.resolve({ result: heard, language: 'ar', segments: [], isAborted: false }) })),
    release: jest.fn(),
  });
}

/** One second of loud audio from the microphone. */
async function speakOneSecond() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      DeviceEventEmitter.emit('NoorRecitationAudio', { data: QUARTER, level: 0.2 });
    });
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  // The screens load the model as soon as it is on the device, and only once per process.
  hear('');
  mockNative.modelReady.mockReturnValue(false);
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
  useRecitationModel.setState({ status: 'missing', received: 0, failure: null });
  useTasmee.setState({ ...initial, active: null, results: [], lastSetup: null, randomMode: 'ayat', randomTimer: false });
});

describe('voice reveal on the session screen (36)', () => {
  it('offers to turn voice on, downloads and verifies the model, then shows the mic', async () => {
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    expect(screen.getByTestId('tasmee-recited')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-voice-enable'));
    expect(screen.getByText('تنزيل النموذج')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-download'));
    });
    expect(mockNative.downloadModel).toHaveBeenCalledWith(RECITATION_MODEL.url, RECITATION_MODEL.fileName, RECITATION_MODEL.sha256);
    expect(useRecitationModel.getState().status).toBe('ready');
    expect(screen.getByTestId('tasmee-mic')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-recited')).toBeNull();
  });

  it('reports a failed download and lets the user retry', async () => {
    mockNative.downloadModel.mockRejectedValueOnce(Object.assign(new Error('bad'), { code: 'checksum' }));
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-voice-enable'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-download'));
    });
    expect(screen.getByTestId('voice-failed')).toBeTruthy();
    expect(screen.getByText('إعادة المحاولة')).toBeTruthy();
  });

  it('listens, reveals the ayah once heard, and moves on', async () => {
    mockNative.modelReady.mockReturnValue(true);
    hear(wordsOf(112, 1).join(' '));
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-mic'));
    });
    expect(mockNative.startCapture).toHaveBeenCalled();
    expect(screen.getByTestId('tasmee-status').props.children).toBe('جاري الاستماع لتلاوتك...');

    await speakOneSecond();
    expect(useTasmee.getState().active!.outcomes).toEqual(['recited']);
    expect(useTasmee.getState().active!.index).toBe(1);
  });

  it('opens the microphone once when the mic is tapped again while starting', async () => {
    mockNative.modelReady.mockReturnValue(true);
    hear('');
    let grant: (v: string) => void = () => undefined;
    (PermissionsAndroid.request as jest.Mock).mockReturnValue(new Promise(resolve => (grant = resolve)));
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mic'));
    expect(screen.getByTestId('tasmee-status').props.children).toBe('جاري تجهيز الاستماع...');
    await fireEvent.press(screen.getByTestId('tasmee-mic')); // cancels
    await act(async () => grant(PermissionsAndroid.RESULTS.GRANTED));
    expect(mockNative.startCapture).not.toHaveBeenCalled();
  });

  it('does not reveal what was not heard, and stops the mic on pause', async () => {
    mockNative.modelReady.mockReturnValue(true);
    hear('كلام آخر لا علاقة له بالآية');
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-mic'));
    });
    await speakOneSecond();
    expect(useTasmee.getState().active!.outcomes).toEqual([]);

    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-pause'));
    });
    expect(mockNative.stopCapture).toHaveBeenCalled();
  });

  it('completes the ayah when its last word is revealed by hand', async () => {
    mockNative.modelReady.mockReturnValue(true);
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    for (let i = 0; i < wordsOf(112, 1).length; i++) {
      await fireEvent.press(screen.getByTestId('tasmee-hidden-next'));
    }
    expect(useTasmee.getState().active!.outcomes).toEqual(['review']);
  });

  it('says so when the microphone is refused', async () => {
    mockNative.modelReady.mockReturnValue(true);
    (PermissionsAndroid.request as jest.Mock).mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    useTasmee.getState().start({ surah: 112, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-mic'));
    });
    expect(screen.getByTestId('tasmee-status').props.children).toBe('يحتاج الكشف بالصوت إلى إذن الميكروفون.');
    expect(mockNative.startCapture).not.toHaveBeenCalled();
  });
});

describe('voice reveal on the random test (42)', () => {
  const tested: SessionResult = {
    id: 'r',
    surah: 112,
    from: 1,
    to: 1,
    ayahs: [1],
    outcomes: ['recited'],
    revealedWords: 0,
    revealedPerAyah: [0],
    durationMs: 1000,
    finishedAt: 0,
    saved: false,
  };

  it('keeps the manual reveal, with a way to turn voice on, until the model is there', async () => {
    useTasmee.setState({ results: [tested] });
    await wrap(<TasmeeRandomScreen />);
    expect(screen.queryByTestId('tasmee-random-mic')).toBeNull();
    expect(screen.getByTestId('tasmee-random-voice-enable')).toBeTruthy();
  });

  it('listens for the answer and reveals it once heard', async () => {
    mockNative.modelReady.mockReturnValue(true);
    hear(wordsOf(112, 1).join(' '));
    useTasmee.setState({ results: [tested] });
    await wrap(<TasmeeRandomScreen />);
    expect(screen.getByTestId('tasmee-random-mic-status').props.children).toBe('اضغط للتسميع');
    await act(async () => {
      fireEvent.press(screen.getByTestId('tasmee-random-mic'));
    });
    await speakOneSecond();
    expect(screen.getByTestId('tasmee-random-answer')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-random-mic')).toBeNull();
    expect(mockNative.stopCapture).toHaveBeenCalled();
  });
});
