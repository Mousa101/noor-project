import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
  Event,
  type PlaybackActiveTrackChangedEvent,
} from 'react-native-track-player';
import { surah, verseIdOf, verseKey } from '../quran/quranData';
import { type SleepSetting, type VerseRange, afterAyah, afterDrillAyah } from './audioModel';
import { sourceFor, surahVerseIds } from './audioSource';
import { useAudio } from './audioStore';
import { recording as findRecording } from './reciters';

/**
 * The one place the app talks to react-native-track-player (ADR-039). A surah is queued as one track per ayah
 * (track id = VerseId), so playback is gapless and the active track is the current ayah. Repeat-ayah, range
 * loops and the sleep timer are applied here, from the playback service, so they also work with the screen off.
 */
let ready: Promise<void> | null = null;
/** Set by our own skips so the track-change handler does not mistake them for an ayah ending. */
let manualSkip = false;
let plays = 1;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;

export function setupPlayer(): Promise<void> {
  ready ??= (async () => {
    try {
      await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
    } catch {
      // Already set up (e.g. after a JS reload): fine.
    }
    await TrackPlayer.updateOptions({
      android: { appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification },
      capabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext, Capability.SkipToPrevious, Capability.SeekTo],
      compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext],
      progressUpdateEventInterval: 1,
    });
  })();
  return ready;
}

/** Plays a surah from an ayah with a recording; the queue covers the surah from its first ayah. */
export async function playSurah(recordingId: string, surahNumber: number, fromAyah = 1, startSeconds = 0) {
  const found = findRecording(recordingId);
  if (!found) {
    throw new Error(`unknown recording ${recordingId}`);
  }
  await setupPlayer();
  const source = sourceFor(found.recording);
  const name = surah(surahNumber).nameArabic;
  const tracks = surahVerseIds(surahNumber).map(verseId => ({
    id: String(verseId),
    url: source.ayahUrl(found.recording, verseId),
    title: `سورة ${name} — الآية ${verseKey(verseId).ayah}`,
    artist: found.reciter.nameArabic,
    album: `سورة ${name}`,
  }));
  manualSkip = true;
  plays = 1;
  await TrackPlayer.reset();
  await TrackPlayer.add(tracks);
  await TrackPlayer.skip(Math.max(0, fromAyah - 1), startSeconds);
  await TrackPlayer.setRate(useAudio.getState().rate);
  manualSkip = false;
  useAudio.getState().startedSurah(recordingId, surahNumber);
  await TrackPlayer.play();
}

export async function skipToVerse(verseId: number) {
  const queue = await TrackPlayer.getQueue();
  const index = queue.findIndex(t => t.id === String(verseId));
  if (index >= 0) {
    manualSkip = true;
    plays = 1;
    await TrackPlayer.skip(index);
    manualSkip = false;
  }
}

export async function seekBy(seconds: number) {
  await TrackPlayer.seekBy(seconds);
}

export async function togglePlay(playing: boolean) {
  await (playing ? TrackPlayer.pause() : TrackPlayer.play());
}

export async function setRate(rate: number) {
  useAudio.getState().setRate(rate);
  await TrackPlayer.setRate(rate);
}

export function setRange(range: VerseRange | null) {
  useAudio.getState().setRange(range);
}

/** Starts (or cancels) the sleep timer; "surah" pauses at the end of the queue instead. */
export function setSleep(setting: SleepSetting) {
  if (sleepTimer) {
    clearTimeout(sleepTimer);
    sleepTimer = null;
  }
  useAudio.getState().setSleep(setting);
  if (typeof setting === 'number') {
    sleepTimer = setTimeout(() => {
      TrackPlayer.pause();
      useAudio.getState().setSleep(null);
    }, setting * 60_000);
  }
}

/**
 * Starts a repetition drill (Tasmee' screen 39): ayat `fromAyah`…`toAyah` of a surah, `times` passes, then a
 * pause back at the first ayah. Other playback (playSurah) ends the drill.
 */
export async function playDrill(recordingId: string, surahNumber: number, fromAyah: number, toAyah: number, times: number) {
  await playSurah(recordingId, surahNumber, fromAyah);
  useAudio.getState().setDrill({ from: verseIdOf(surahNumber, fromAyah), to: verseIdOf(surahNumber, toAyah), times, passes: 0 });
}

/** Changes how many passes the drill in progress makes; it stops after the current pass if already reached. */
export function setDrillTimes(times: number) {
  const { drill, setDrill } = useAudio.getState();
  if (drill) {
    setDrill({ ...drill, times });
  }
}

export async function stopDrill() {
  if (useAudio.getState().drill) {
    useAudio.getState().setDrill(null);
    await TrackPlayer.pause();
  }
}

/** Applies the drill rules when an ayah ends; false when no drill is set. */
async function drillStep(finished: number, queueEnded: boolean): Promise<boolean> {
  const drill = useAudio.getState().drill;
  if (!drill) {
    return false;
  }
  const decision = afterDrillAyah(finished, drill);
  if (decision.action === 'continue') {
    return true;
  }
  plays = 1;
  useAudio.getState().setDrill({ ...drill, passes: decision.passes });
  if (decision.action === 'jump') {
    await skipToVerse(decision.verseId);
    if (queueEnded) {
      await TrackPlayer.play();
    }
  } else {
    await TrackPlayer.pause();
    await skipToVerse(drill.from);
  }
  return true;
}

/** Track changes: count plays and apply repeat-ayah / range rules when an ayah ended by itself. */
export async function onActiveTrackChanged(event: PlaybackActiveTrackChangedEvent) {
  const current = event.track?.id ? Number(event.track.id) : null;
  if (current) {
    useAudio.getState().listened(current, event.track?.artist ?? '');
  }
  if (manualSkip || event.lastTrack?.id === undefined || event.lastIndex === undefined || event.index === undefined) {
    return;
  }
  const finished = Number(event.lastTrack.id);
  if (await drillStep(finished, false)) {
    return;
  }
  const queue = await TrackPlayer.getQueue();
  const lastVerse = Number(queue[queue.length - 1].id);
  const { repeatAyah, range } = useAudio.getState();
  const decision = afterAyah(finished, lastVerse, { repeatAyah, range, plays });
  if (decision.action === 'replay') {
    plays += 1;
    manualSkip = true;
    await TrackPlayer.skip(event.lastIndex);
    manualSkip = false;
  } else if (decision.action === 'jump') {
    plays = 1;
    await skipToVerse(decision.verseId);
  } else {
    plays = 1;
  }
}

/** End of the queue: the last ayah may still need its repeats or a range loop; otherwise "end of surah" sleep. */
export async function onQueueEnded() {
  const queue = await TrackPlayer.getQueue();
  if (queue.length === 0) {
    return;
  }
  const lastVerse = Number(queue[queue.length - 1].id);
  if (await drillStep(lastVerse, true)) {
    return;
  }
  const { repeatAyah, range } = useAudio.getState();
  const decision = afterAyah(lastVerse, lastVerse, { repeatAyah, range, plays });
  if (decision.action === 'replay') {
    plays += 1;
    manualSkip = true;
    await TrackPlayer.skip(queue.length - 1);
    manualSkip = false;
    await TrackPlayer.play();
  } else if (decision.action === 'jump') {
    plays = 1;
    await skipToVerse(decision.verseId);
    await TrackPlayer.play();
  } else if (useAudio.getState().sleep === 'surah') {
    useAudio.getState().setSleep(null);
  }
}

/** Registered in index.js: remote controls (notification, lock screen, headset) and the repeat rules. */
export async function PlaybackService() {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  TrackPlayer.addEventListener(Event.RemoteNext, () => TrackPlayer.skipToNext());
  TrackPlayer.addEventListener(Event.RemotePrevious, () => TrackPlayer.skipToPrevious());
  TrackPlayer.addEventListener(Event.RemoteSeek, e => TrackPlayer.seekTo(e.position));
  TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, onActiveTrackChanged);
  TrackPlayer.addEventListener(Event.PlaybackQueueEnded, onQueueEnded);
}

/** For tests: resets module state. */
export function __resetPlayerController() {
  ready = null;
  manualSkip = false;
  plays = 1;
  if (sleepTimer) {
    clearTimeout(sleepTimer);
  }
  sleepTimer = null;
}
