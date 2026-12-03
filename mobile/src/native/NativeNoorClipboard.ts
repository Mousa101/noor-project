import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Copies plain text to the Android clipboard (`app.noor.mobile.clipboard`): verse and tafsir "نسخ" (screen 09).
 * NOOR's own module (ADR-034) instead of a clipboard library; it only writes, it never reads the clipboard.
 */
export interface Spec extends TurboModule {
  copy(label: string, text: string): void;
}

export default TurboModuleRegistry.get<Spec>('NoorClipboard');
