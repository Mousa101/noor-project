import { NativeEventEmitter } from 'react-native';
import { create } from 'zustand';
import NativeNoorRecitation from '../../../native/NativeNoorRecitation';
import { config } from '../../../shared/config/config';

/**
 * The on-device recitation model (ADR-040), built by `tools/recitation-model`: tarteel-ai/whisper-base-ar-quran
 * (Apache-2.0) in whisper.cpp format, quantized to q8_0. The app keeps exactly this file and checks its SHA-256.
 */
export const RECITATION_MODEL = {
  fileName: 'ggml-whisper-base-ar-quran-q8_0.bin',
  sha256: '72194195f7d280adebec57acf2c6e01e209484322ec1cec21c275a3c0b1e3d77',
  bytes: 81_768_585,
  /** Served by the API outside production; production hosting follows D-01. */
  url: `${config.apiBaseUrl}/api/v1/recitation/models/ggml-whisper-base-ar-quran-q8_0.bin`,
} as const;

export const DOWNLOAD_EVENT = 'NoorRecitationDownload';

/** Why a download failed, as the native module reports it. */
export type DownloadFailure = 'network' | 'checksum' | 'storage' | 'busy';

export type ModelStatus = 'unsupported' | 'missing' | 'downloading' | 'ready' | 'failed';

interface ModelState {
  status: ModelStatus;
  received: number;
  total: number;
  failure: DownloadFailure | null;
  /** Reads the status from the device (cheap: a marker file, no hashing). */
  refresh: () => void;
  download: () => Promise<void>;
  cancel: () => void;
}

/** The native module exists only where voice reveal is built (Android first; not on iOS yet). */
export function voiceSupported(): boolean {
  return NativeNoorRecitation != null;
}

function initialStatus(): ModelStatus {
  if (!voiceSupported()) {
    return 'unsupported';
  }
  try {
    return NativeNoorRecitation!.modelReady(RECITATION_MODEL.fileName, RECITATION_MODEL.sha256) ? 'ready' : 'missing';
  } catch {
    return 'missing';
  }
}

/** Download state of the model. Not persisted: the file on the device is the truth. */
export const useRecitationModel = create<ModelState>()((set, get) => ({
  status: 'missing',
  received: 0,
  total: RECITATION_MODEL.bytes,
  failure: null,

  refresh: () => {
    if (get().status !== 'downloading') {
      set({ status: initialStatus() });
    }
  },

  download: async () => {
    const native = NativeNoorRecitation;
    if (!voiceSupported() || !native || get().status === 'downloading') {
      return;
    }
    set({ status: 'downloading', received: 0, total: RECITATION_MODEL.bytes, failure: null });
    const emitter = new NativeEventEmitter<{ [DOWNLOAD_EVENT]: [{ received: number; total: number }] }>(native);
    const sub = emitter.addListener(DOWNLOAD_EVENT, (e: { received: number; total: number }) =>
      set({ received: e.received, total: e.total > 0 ? e.total : RECITATION_MODEL.bytes }),
    );
    try {
      await native.downloadModel(RECITATION_MODEL.url, RECITATION_MODEL.fileName, RECITATION_MODEL.sha256);
      set({ status: 'ready', received: RECITATION_MODEL.bytes });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'cancelled') {
        set({ status: 'missing' });
      } else {
        set({ status: 'failed', failure: code === 'checksum' || code === 'storage' || code === 'busy' ? code : 'network' });
      }
    } finally {
      sub.remove();
    }
  },

  cancel: () => NativeNoorRecitation?.cancelDownload(),
}));
