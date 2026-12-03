import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { arabicDigits } from '../home/homeModel';
import { countForm } from './adhkarData';

type Noun = 'times' | 'dhikr' | 'bab';

/** Arabic counted phrases with Arabic-Indic digits: "مرة واحدة", "٣ مرات", "٢٤ ذكراً", "١٨ باباً". */
export function useCountText() {
  const { t } = useTranslation();
  return useCallback(
    (noun: Noun, n: number) => {
      const key = countForm(n, { one: 'One', two: 'Two', few: 'Few', many: 'Many' });
      return t(`adhkar.${noun}${key}`, { n: arabicDigits(String(n)) });
    },
    [t],
  );
}

export const num = (n: number) => arabicDigits(String(n));
