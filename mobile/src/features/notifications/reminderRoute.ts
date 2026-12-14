import { surahStartPage } from '../quran/quranData';
import type { AdhkarReminder } from './adhkarRemindersStore';

const AL_KAHF = 18;
/** Chapters of Hisn al-Muslim: on waking, before sleep, and on the prayer upon the Prophet ﷺ. */
const CHAPTERS = { waking: 1, sleep: 28, salawat: 107 };

/** The page a reminder leads to, from the phone's notification and from the notifications page (02). */
export function reminderRoute(reminder: AdhkarReminder) {
  switch (reminder) {
    case 'morning':
    case 'evening':
      return { name: 'AdhkarReader', params: { wird: reminder } } as const;
    case 'sleep':
    case 'waking':
    case 'salawat':
      return { name: 'AdhkarChapter', params: { chapterIds: [CHAPTERS[reminder]] } } as const;
    case 'kahf':
      return { name: 'MushafReader', params: { page: surahStartPage(AL_KAHF) } } as const;
    case 'tasbih':
      return { name: 'Tasbeeh', params: undefined } as const;
    case 'qiyam':
      return { name: 'PrayerTimes', params: undefined } as const;
  }
}
