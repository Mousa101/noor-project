import React from 'react';
import TrackPlayer from 'react-native-track-player';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { verseIdOf } from '../../quran/quranData';
import { afterAyah, clock, nextStep, normalizeRange, REPEAT_STEPS } from '../audioModel';
import { everyayahSource, surahVerseIds } from '../audioSource';
import { currentRecordingId, useAudio } from '../audioStore';
import { __resetPlayerController, onActiveTrackChanged, onQueueEnded, playSurah } from '../playerController';
import { PlayerScreen } from '../PlayerScreen';
import { RECITERS, isAvailable, recording } from '../reciters';
import { RecitersScreen } from '../RecitersScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

type MockPlayer = typeof TrackPlayer & { __state: { queue: { id: string }[]; index?: number; playing: boolean; rate: number }; __reset: () => void };
const player = TrackPlayer as MockPlayer;
const initial = useAudio.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);

beforeEach(() => {
  player.__reset();
  __resetPlayerController();
  jest.clearAllMocks();
  useAudio.setState({ ...initial, reciterId: 'husary', recordingByReciter: {}, favouriteReciters: [], history: [], rate: 1, repeatAyah: 1, range: null, sleep: null, nowPlaying: null });
});

/** Simulates the active ayah changing by itself from `from` to the next one. */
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

describe('reciter catalogue and sources (ADR-039)', () => {
  it('lists the ten reciters in two categories, al-Sha’sha’i without a source', () => {
    expect(RECITERS).toHaveLength(10);
    expect(RECITERS.filter(r => r.category === 'classical')).toHaveLength(5);
    expect(RECITERS.filter(isAvailable).map(r => r.id)).not.toContain('shashai');
  });

  it('builds everyayah per-ayah URLs from frozen VerseIds', () => {
    const rec = recording('husary-murattal')!.recording;
    expect(everyayahSource.ayahUrl(rec, 1)).toBe('https://everyayah.com/data/Husary_128kbps/001001.mp3');
    expect(everyayahSource.ayahUrl(rec, 6236)).toBe('https://everyayah.com/data/Husary_128kbps/114006.mp3');
    expect(surahVerseIds(18, 109)).toEqual([verseIdOf(18, 109), verseIdOf(18, 110)]);
  });
});

describe('repeat rules', () => {
  it('replays an ayah until its count, then loops the range or continues', () => {
    expect(afterAyah(10, 20, { repeatAyah: 3, range: null, plays: 1 })).toEqual({ action: 'replay' });
    expect(afterAyah(10, 20, { repeatAyah: 3, range: null, plays: 3 })).toEqual({ action: 'continue' });
    expect(afterAyah(15, 20, { repeatAyah: 1, range: { from: 12, to: 15 }, plays: 1 })).toEqual({ action: 'jump', verseId: 12 });
    expect(afterAyah(20, 20, { repeatAyah: 1, range: null, plays: 1 })).toEqual({ action: 'stop' });
    expect(afterAyah(20, 20, { repeatAyah: 'infinite', range: null, plays: 9 })).toEqual({ action: 'replay' });
  });

  it('normalises ranges and steps settings', () => {
    expect(normalizeRange(15, 5, 1, 10)).toEqual({ from: 5, to: 10 });
    expect(nextStep(REPEAT_STEPS, 'infinite')).toBe(1);
    expect(clock(255)).toBe('04:15');
  });
});

describe('player controller', () => {
  it('queues the surah one ayah per track and starts at the chosen ayah', async () => {
    await playSurah('husary-murattal', 18, 10);
    expect(player.__state.queue).toHaveLength(110);
    expect(player.__state.queue[0].id).toBe(String(verseIdOf(18, 1)));
    expect(player.__state.index).toBe(9);
    expect(player.__state.playing).toBe(true);
    expect(useAudio.getState().nowPlaying).toEqual({ recordingId: 'husary-murattal', surah: 18 });
  });

  it('repeats an ayah the chosen number of times, then moves on', async () => {
    useAudio.setState({ repeatAyah: 3 });
    await playSurah('husary-murattal', 1);
    await naturalAdvance(0);
    expect(player.__state.index).toBe(0); // replay 2
    await naturalAdvance(0);
    expect(player.__state.index).toBe(0); // replay 3
    await naturalAdvance(0);
    expect(player.__state.index).toBe(1); // done: next ayah
  });

  it('loops a range and repeats the last ayah at the end of the queue', async () => {
    await playSurah('husary-murattal', 1);
    useAudio.setState({ range: { from: 2, to: 3 } });
    await naturalAdvance(1);
    await naturalAdvance(2); // 3 finished: back to 2
    expect(player.__state.index).toBe(1);
    useAudio.setState({ range: null, repeatAyah: 3 });
    player.__state.index = 6;
    await onQueueEnded();
    expect(player.__state.index).toBe(6);
    expect(player.__state.playing).toBe(true);
  });

  it('records listening history for "continue listening"', async () => {
    await playSurah('minshawi-murattal', 36, 12);
    await onActiveTrackChanged({ index: 11, track: player.__state.queue[11] as never, lastPosition: 0 } as never);
    expect(useAudio.getState().history[0]).toMatchObject({ recordingId: 'minshawi-murattal', surah: 36, verseId: verseIdOf(36, 12) });
  });
});

describe('Audio screens (07, 08)', () => {
  it('07: lists reciters by category, marks unavailable ones, and opens listening mode', async () => {
    await wrap(<RecitersScreen />);
    expect(screen.getByTestId('reciter-unavailable-shashai')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reciter-chip-contemporary'));
    expect(screen.queryByTestId('reciter-husary')).toBeNull();
    expect(screen.getByTestId('reciter-dosari')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reciter-fav-dosari'));
    expect(useAudio.getState().favouriteReciters).toEqual(['dosari']);
    await fireEvent.press(screen.getByTestId('reciter-choose-dosari'));
    expect(currentRecordingId(useAudio.getState())).toBe('dosari-murattal');
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Quran', params: { mode: 'listening' } });
  });

  it('08: shows the playing surah and ayah, and its controls change the settings', async () => {
    await playSurah('husary-murattal', 18, 10);
    await wrap(<PlayerScreen />);
    expect(screen.getByTestId('player-surah')).toHaveTextContent(/سورة الكهف/);
    expect(screen.getByTestId('player-ayah')).toHaveTextContent(/الآية الحالية \[١٠\]/);
    expect(screen.getByTestId('player-reciter')).toHaveTextContent('محمود خليل الحصري');
    await fireEvent.press(screen.getByTestId('player-repeat'));
    expect(useAudio.getState().repeatAyah).toBe(3);
    await fireEvent.press(screen.getByTestId('player-speed'));
    expect(player.__state.rate).toBe(1.25);
    await fireEvent.press(screen.getByTestId('player-range'));
    await fireEvent.press(screen.getByTestId('range-apply'));
    expect(useAudio.getState().range).toEqual({ from: verseIdOf(18, 10), to: verseIdOf(18, 19) });
    await fireEvent.press(screen.getByTestId('player-tafsir'));
    expect(mockNavigate).toHaveBeenCalledWith('Tafsir', { verseId: verseIdOf(18, 10) });
    await fireEvent.press(screen.getByTestId('player-toggle'));
    expect(player.__state.playing).toBe(false);
  });

  it('08: says nothing is playing before a surah is chosen', async () => {
    await wrap(<PlayerScreen />);
    expect(screen.getByTestId('player-empty')).toBeTruthy();
  });
});
