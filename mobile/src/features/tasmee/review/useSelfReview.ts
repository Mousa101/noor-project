import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import TrackPlayer from 'react-native-track-player';
import NativeNoorRecorder from '../../../native/NativeNoorRecorder';
import { stopDrill } from '../../audio/playerController';
import { askMicrophone, askingPermission } from '../voice/recognizer';
import { useRecordings } from './recordingsStore';

export type SelfReviewState = 'idle' | 'starting' | 'recording' | 'playing';
export type SelfReviewError = 'permission' | 'unavailable' | 'empty' | 'missing';

/** Far longer than the longest ayah (2:282) takes: only for a recording that was forgotten. */
export const MAX_RECORDING_MS = 15 * 60_000;

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

/** Recitation and the user's recording never sound together. */
async function silenceRecitation() {
  await stopDrill().catch(() => undefined);
  await TrackPlayer.pause().catch(() => undefined); // rejects when nothing was ever played
}

/**
 * Recording one ayah and listening to it (37). The microphone opens only on the user's touch; leaving the screen
 * or the app ends the recording and keeps it.
 */
export function useSelfReview(verseId: number) {
  const { t } = useTranslation();
  const recording = useRecordings(s => s.byVerse[verseId]) ?? null;
  const [state, setState] = useState<SelfReviewState>('idle');
  const [error, setError] = useState<SelfReviewError | null>(null);
  /** The same state, readable at once from events. */
  const current = useRef<SelfReviewState>('idle');
  /** Bumped by every start and stop, so whatever was overtaken gives up. */
  const turn = useRef(0);

  const go = useCallback((next: SelfReviewState) => {
    current.current = next;
    setState(next);
  }, []);
  const fail = useCallback(
    (e: unknown) => {
      const code = codeOf(e);
      setError(code === 'permission' || code === 'empty' || code === 'missing' ? code : 'unavailable');
      go('idle');
    },
    [go],
  );

  const finish = useCallback(async () => {
    if (current.current !== 'recording') {
      return;
    }
    go('idle');
    try {
      const durationMs = await NativeNoorRecorder!.stopRecording();
      useRecordings.getState().saved(verseId, durationMs);
    } catch (e) {
      fail(e);
    }
  }, [verseId, go, fail]);

  const record = useCallback(async () => {
    const native = NativeNoorRecorder;
    if (!native) {
      setError('unavailable');
      return;
    }
    const mine = ++turn.current;
    native.stopPlayback();
    setError(null);
    go('starting');
    try {
      if (!(await askMicrophone(t('tasmee.micPermissionTitle'), t('tasmee.recordPermissionBody'), t('tasmee.micPermissionOk')))) {
        throw Object.assign(new Error('denied'), { code: 'permission' });
      }
      await silenceRecitation();
      if (mine !== turn.current) {
        return;
      }
      await native.startRecording(verseId);
      if (mine !== turn.current) {
        native.cancelRecording();
        return;
      }
      go('recording');
    } catch (e) {
      if (mine === turn.current) {
        fail(e);
      }
    }
  }, [verseId, t, go, fail]);

  const play = useCallback(async () => {
    const native = NativeNoorRecorder;
    if (!native) {
      setError('unavailable');
      return;
    }
    const mine = ++turn.current;
    setError(null);
    go('playing');
    try {
      await silenceRecitation();
      if (mine !== turn.current) {
        return;
      }
      await native.play(verseId);
      if (mine === turn.current) {
        go('idle');
      }
    } catch (e) {
      if (mine === turn.current) {
        if (codeOf(e) === 'missing') {
          useRecordings.getState().forget(verseId);
        }
        fail(e);
      }
    }
  }, [verseId, go, fail]);

  /** Ends whatever is going on; a recording is kept. */
  const stop = useCallback(() => {
    if (current.current === 'recording') {
      finish();
    } else if (current.current !== 'idle') {
      turn.current += 1;
      NativeNoorRecorder?.stopPlayback();
      go('idle');
    }
  }, [finish, go]);

  useEffect(() => {
    if (state !== 'recording') {
      return;
    }
    const limit = setTimeout(finish, MAX_RECORDING_MS);
    return () => clearTimeout(limit);
  }, [state, finish]);

  useFocusEffect(useCallback(() => stop, [stop]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next !== 'active' && !askingPermission()) {
        stop();
      }
    });
    return () => sub.remove();
  }, [stop]);

  return {
    recording,
    state,
    error,
    toggleRecording: () => {
      if (current.current === 'recording' || current.current === 'starting') {
        stop();
      } else {
        record();
      }
    },
    togglePlayback: () => {
      if (current.current === 'playing') {
        stop();
      } else {
        play();
      }
    },
    stop,
  };
}
