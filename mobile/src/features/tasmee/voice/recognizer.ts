import { NativeEventEmitter, PermissionsAndroid } from 'react-native';
// whisper.rn's package `exports` only maps subpaths (./*), so the entry point is imported as `whisper.rn/index`.
import { type WhisperContext, initWhisper } from 'whisper.rn/index';
import NativeNoorRecitation from '../../../native/NativeNoorRecitation';
import { AyahListener, decodePcm } from './ayahListener';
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
  /** Starts the microphone. Rejects with a `RecognizerError`. */
  start(handlers: RecognizerHandlers): Promise<void>;
  /** The ayah to listen for (forgets what was heard before). */
  expect(words: readonly string[], opensWithLetters: boolean): void;
  /** Keep the microphone but stop matching (e.g. while paused). */
  idle(): void;
  stop(): void;
}

let whisper: Promise<WhisperContext> | null = null;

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

async function askMicrophone(title: string, message: string, ok: string): Promise<boolean> {
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title,
    message,
    buttonPositive: ok,
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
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
  let pending: { words: readonly string[]; opensWithLetters: boolean } | null = null;

  return {
    async start(handlers) {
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
      listener = new AyahListener(
        {
          transcribe: async pcm => {
            const buffer = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer;
            const { promise } = context.transcribeData(buffer, { language: 'ar', maxThreads: 4, temperature: 0 });
            return (await promise).result;
          },
        },
        handlers.onRecited,
      );
      if (pending) {
        listener.expect(pending.words, pending.opensWithLetters);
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
    },
    expect(words, opensWithLetters) {
      pending = { words, opensWithLetters };
      listener?.expect(words, opensWithLetters);
    },
    idle() {
      pending = null;
      listener?.idle();
    },
    stop() {
      NativeNoorRecitation?.stopCapture();
      subscription?.remove();
      subscription = null;
      listener = null;
    },
  };
}
