/** Screen 24 target pills: 33 · 100 · 500 · 1000 · مفتوح. The custom sheet offers 33 · 100 · 500 · مفتوح. */
export type Target = 33 | 100 | 500 | 1000 | 'open';
export const TARGETS: readonly Target[] = [33, 100, 500, 1000, 'open'];
export const CUSTOM_TARGETS: readonly Target[] = [33, 100, 500, 'open'];

export interface Dhikr {
  id: string;
  text: string;
  /** Default target when the dhikr is first chosen. */
  target: Target;
  /** Name in the daily harvest when it differs from the text (design: "الصلاة على النبي ﷺ"). */
  harvestLabel?: string;
  /** Only custom dhikr carry a virtue/intention, written by the user. */
  virtue?: string;
  custom?: boolean;
}

/**
 * Interim preset list approved by the product owner (ADR-035), from the approved design's chips and their
 * default targets. **Text only:** the virtue lines in the design are hadith-derived and wait for the verified
 * adhkar dataset (D-16), which will replace this list. Ids are stable: daily totals are stored under them.
 */
export const PRESETS: readonly Dhikr[] = [
  { id: 'subhan-allah-wa-bihamdih', text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', target: 100 },
  { id: 'astaghfirullah-al-azim', text: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ', target: 100 },
  { id: 'la-ilaha-illallah', text: 'لَا إِلَهَ إِلَّا اللَّهُ', target: 33 },
  { id: 'salawat', text: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', target: 100, harvestLabel: 'الصلاة على النبي ﷺ' },
];

export const MAX_DHIKR_LENGTH = 120;
export const MAX_VIRTUE_LENGTH = 120;

export interface Session {
  count: number;
  /** "دورة": starts at 1 and goes up each time the target is reached. */
  cycle: number;
}

export const NEW_SESSION: Session = { count: 0, cycle: 1 };

/**
 * One tap. Reaching the target starts the next cycle at 0 (as in the design's prototype); an open target
 * just counts.
 */
export function tapSession(session: Session, target: Target): { session: Session; completedCycle: boolean } {
  const count = session.count + 1;
  if (target !== 'open' && count >= target) {
    return { session: { count: 0, cycle: session.cycle + 1 }, completedCycle: true };
  }
  return { session: { count, cycle: session.cycle }, completedCycle: false };
}

/** Ring fill 0…1. An open target shows a full ring, as in the design. */
export function ringProgress(count: number, target: Target): number {
  return target === 'open' ? 1 : Math.min(count / target, 1);
}

/** Device-local calendar day, the boundary of the daily harvest. */
export function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface HarvestRow {
  id: string;
  label: string;
  count: number;
  /** Share of the day's total, 0…1. */
  share: number;
}

/** Today's totals per dhikr, largest first. Dhikr no longer in the list are skipped. */
export function harvestRows(totals: Record<string, number>, dhikrs: readonly Dhikr[]): HarvestRow[] {
  const sum = Object.values(totals).reduce((a, b) => a + b, 0);
  return dhikrs
    .filter(d => (totals[d.id] ?? 0) > 0)
    .map(d => ({ id: d.id, label: d.harvestLabel ?? d.text, count: totals[d.id], share: sum ? totals[d.id] / sum : 0 }))
    .sort((a, b) => b.count - a.count);
}

export function normalizeDhikrText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_DHIKR_LENGTH);
}
