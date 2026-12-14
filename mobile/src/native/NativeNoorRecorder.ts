import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * The user's own recordings for self-review in Tasmee' (screen 37, ADR-046; Android, `app.noor.mobile.recorder`).
 * One AAC file per ayah (VerseId) in the app's private files, outside backups; nothing leaves the phone.
 * RECORD_AUDIO must be granted first (asked from JS).
 */
export interface Spec extends TurboModule {
  /** Rejects with code `permission`, or `unavailable` when the microphone cannot start. */
  startRecording(verseId: number): Promise<void>;
  /** Keeps the recording in place of the ayah's earlier one; resolves with its length in ms. Rejects with `empty` when too short. */
  stopRecording(): Promise<number>;
  cancelRecording(): void;
  /** Resolves when playback ends: true at the end of the recording, false when stopped. Rejects with `missing`. */
  play(verseId: number): Promise<boolean>;
  stopPlayback(): void;
  deleteAll(): void;
}

export default TurboModuleRegistry.get<Spec>('NoorRecorder');
