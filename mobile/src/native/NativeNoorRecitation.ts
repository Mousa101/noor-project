import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * NOOR's recitation module (Android, `app.noor.mobile.recitation`) for Tasmee' voice reveal (ADR-040). Audio never
 * leaves the device and is never written to disk here.
 *
 * Microphone: `startCapture` records 16 kHz mono 16-bit PCM (what whisper.cpp takes) and emits
 * `NoorRecitationAudio` events about four times a second: `{ data, level }`, `data` the samples as base64
 * (little-endian int16) and `level` their RMS loudness, 0–1. RECORD_AUDIO must be granted first (asked from JS).
 *
 * Model file: kept in the app's private files. `downloadModel` resumes a partial download, checks the SHA-256 and
 * only then moves the file into place; it emits `NoorRecitationDownload` events `{ received, total }`.
 * `modelReady` trusts a marker written after a successful check, so the 82 MB file is not hashed at every start.
 */
export interface Spec extends TurboModule {
  /** Absolute path of a model file, whether or not it exists yet. */
  modelPath(fileName: string): string;
  /** True when the file is in place and was verified against this SHA-256. */
  modelReady(fileName: string, sha256: string): boolean;
  /** Resolves with the path once the file is downloaded and verified; rejects with code `checksum`, `network`, `cancelled` or `storage`. */
  downloadModel(url: string, fileName: string, sha256: string): Promise<string>;
  cancelDownload(): void;
  deleteModel(fileName: string): void;

  /** Rejects with code `permission` when RECORD_AUDIO is not granted, `unavailable` when the microphone cannot start. */
  startCapture(): Promise<void>;
  stopCapture(): void;

  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('NoorRecitation');
