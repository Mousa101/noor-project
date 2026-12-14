import { NativeEventEmitter, PermissionsAndroid } from 'react-native';
// whisper.rn's package `exports` only maps subpaths (./*), so the entry point is imported as `whisper.rn/index`.
import { type WhisperContext, initWhisper } from 'whisper.rn/index';
import NativeNoorRecitation from '../../../native/NativeNoorRecitation';
import { AyahListener, SAMPLE_RATE, decodePcm } from './ayahListener';
import { RECITATION_MODEL } from './recitationModel';

export const AUDIO_EVENT = 'NoorRecitationAudio';

/** Why listening could not start. */
export type RecognizerError = 'permission' | 'unavailable' | 'model';

export interface RecognizerHandlers {
  /** The expected ayah was heard. */
  onRecited: () => void;
  /** Loudness 0–1, about four times a second, for the mic's animation. */
  onLevel?: (level: number) => void;
}

/**
 * ADR-040's `RecitationRecognizer`: listens on the device and says only "this ayah was recited". The engine
 * behind it (today whisper.cpp through whisper.rn) can change without touching the screens.
 */
export interface RecitationRecognizer {
  /** Starts the microphone. Rejects with a `RecognizerError`; resolves false when `stop` was called meanwhile. */
  start(handlers: RecognizerHandlers): Promise<boolean>;
  /** The ayah to listen for, and the one after it, if the reciter goes on to that. */
  expect(words: readonly string[], opensWithLetters: boolean, next?: readonly string[]): void;
  /** Keep the microphone but stop matching (e.g. while paused). */
  idle(): void;
  stop(): void;
}

/** Encoder positions per second of audio, and the whole 30 s window. */
const CTX_PER_SECOND = 50;
const FULL_CTX = 1500;
/** Room after the audio, and the least that transcribed the test clips exactly. */
const CTX_MARGIN = 100;
const MIN_CTX = 300;
/** More text than anyone recites: on unclear audio the model can repeat a word until its window is full. */
const TOKENS_PER_SECOND = 12;
const MIN_TOKENS = 24;

/**
 * How the model runs. Measured on a Helio G99 (2026-12-13): a 6 s ayah took 4.7 s; with the encoder limited to the
 * audio there is and dot product instructions (both in our whisper.rn patch) 0.5 s, with the same text. Two threads are
 * as fast as four there (two fast cores) and leave the rest to the interface. Without `temperatureInc: 0` unclear audio
 * is decoded again up to five times.
 */
export function transcribeOptions(samples: number) {
  const audioCtx = Math.max(MIN_CTX, Math.ceil((samples / SAMPLE_RATE) * CTX_PER_SECOND) + CTX_MARGIN);
  return {
    language: 'ar',
    maxThreads: 2,
    temperature: 0,
    temperatureInc: 0,
    audioCtx: audioCtx < FULL_CTX ? audioCtx : 0,
    maxTokens: MIN_TOKENS + Math.ceil((samples / SAMPLE_RATE) * TOKENS_PER_SECOND),
  };
}

let whisper: Promise<WhisperContext> | null = null;

/** Loads the model ahead of the first tap on the mic (over a second). A failure is reported when listening starts. */
export function warmModel(): void {
  if (NativeNoorRecitation) {
    loadModel().catch(() => undefined);
  }
}

/** True while Android's permission dialog is open: the app is in the background then, but the user has not left. */
let asking = false;
export const askingPermission = () => asking;

/** The model, loaded once and kept for the next session (loading takes a moment). */
function loadModel(): Promise<WhisperContext> {
  if (!whisper) {
    const path = NativeNoorRecitation!.modelPath(RECITATION_MODEL.fileName);
    whisper = initWhisper({ filePath: path, useGpu: false }).catch((error: unknown) => {
      whisper = null;
      throw error;
    });
  }
  return whisper as Promise<WhisperContext>;
}

export async function askMicrophone(title: string, message: string, ok: string): Promise<boolean> {
  asking = true;
  try {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title,
      message,
      buttonPositive: ok,
    });
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } finally {
    asking = false;
  }
}

/** Texts for Android's permission dialog when it shows a rationale. */
export interface PermissionTexts {
  title: string;
  message: string;
  ok: string;
}

export function createRecognizer(permission: PermissionTexts): RecitationRecognizer {
  let listener: AyahListener | null = null;
  let subscription: { remove: () => void } | null = null;
  /** Bumped by `start` and `stop`, so a start that was overtaken does not open the microphone. */
  let turn = 0;
  let pending: { words: readonly string[]; opensWithLetters: boolean; next?: readonly string[] } | null = null;

  return {
    async start(handlers) {
      const mine = ++turn;
      const native = NativeNoorRecitation;
      if (!native) {
        throw 'unavailable' satisfies RecognizerError;
      }
      if (!(await askMicrophone(permission.title, permission.message, permission.ok))) {
        throw 'permission' satisfies RecognizerError;
      }
      let context: WhisperContext;
      try {
        context = await loadModel();
      } catch {
        throw 'model' satisfies RecognizerError;
      }
      if (mine !== turn) {
        return false;
      }
      listener = new AyahListener(
        {
          transcribe: async pcm => {
            const buffer = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer;
            const { promise } = context.transcribeData(buffer, transcribeOptions(pcm.length));
            return (await promise).result;
          },
        },
        handlers.onRecited,
      );
      if (pending) {
        listener.expect(pending.words, pending.opensWithLetters, pending.next);
      }
      const emitter = new NativeEventEmitter<{ [AUDIO_EVENT]: [{ data: string; level: number }] }>(native);
      subscription = emitter.addListener(AUDIO_EVENT, (e: { data: string; level: number }) => {
        handlers.onLevel?.(e.level);
        listener?.push(decodePcm(e.data), e.level);
      });
      try {
        await native.startCapture();
      } catch (e) {
        subscription.remove();
        subscription = null;
        listener = null;
        throw ((e as { code?: string }).code === 'permission' ? 'permission' : 'unavailable') satisfies RecognizerError;
      }
      if (mine !== turn) {
        native.stopCapture();
        return false;
      }
      return true;
    },
    expect(words, opensWithLetters, next) {
      pending = { words, opensWithLetters, next };
      listener?.expect(words, opensWithLetters, next);
    },
    idle() {
      pending = null;
      listener?.idle();
    },
    stop() {
      turn += 1;
      NativeNoorRecitation?.stopCapture();
      subscription?.remove();
      subscription = null;
      listener = null;
    },
  };
}
