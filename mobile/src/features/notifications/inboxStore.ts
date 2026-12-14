import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import type { AdhkarReminder } from './adhkarRemindersStore';

/** The two plans that set alarms. */
export type InboxSource = 'adhan' | 'adhkar';

export interface InboxItem {
  id: string;
  source: InboxSource;
  /** Set for adhkar reminders: the page it opens. */
  reminder?: AdhkarReminder;
  title: string;
  body: string;
  /** When it was due, in milliseconds. */
  at: number;
}

const DAY = 24 * 60 * 60_000;
/** The page keeps a week. */
export const INBOX_DAYS = 7;

interface InboxState {
  /** What the alarms now set will show, per source. */
  planned: Record<InboxSource, InboxItem[]>;
  /** What was due and not cleared by age, newest first. */
  items: InboxItem[];
  read: string[];
  /** Moves what has come due into the list. */
  collect: (now?: number) => void;
  /** Called with each new plan, so the list does not depend on the app running when an alarm rings. */
  plan: (source: InboxSource, items: InboxItem[], now?: number) => void;
  markRead: (ids: readonly string[]) => void;
}

/** Screen 02's list, on this device only. A server inbox for registered users comes with Phase 4. */
export const useInbox = create<InboxState>()(
  persist(
    (set, get) => ({
      planned: { adhan: [], adhkar: [] },
      items: [],
      read: [],
      collect: (now = Date.now()) => {
        const { planned, items, read } = get();
        const due = [...planned.adhan, ...planned.adhkar].filter(i => i.at <= now);
        const kept = items.filter(i => i.at > now - INBOX_DAYS * DAY);
        if (due.length === 0 && kept.length === items.length) {
          return;
        }
        const known = new Set(kept.map(i => i.id));
        const next = [...due.filter(i => !known.has(i.id) && i.at > now - INBOX_DAYS * DAY), ...kept].sort((a, b) => b.at - a.at);
        const ids = new Set(next.map(i => i.id));
        const ahead = (list: InboxItem[]) => list.filter(i => i.at > now);
        set({ items: next, read: read.filter(id => ids.has(id)), planned: { adhan: ahead(planned.adhan), adhkar: ahead(planned.adhkar) } });
      },
      plan: (source, items, now = Date.now()) => {
        get().collect(now);
        set(s => ({ planned: { ...s.planned, [source]: items } }));
      },
      markRead: ids => set(s => ({ read: [...new Set([...s.read, ...ids])] })),
    }),
    { name: 'noor.inbox.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);

export function unreadCount(state: Pick<InboxState, 'items' | 'read'>): number {
  const read = new Set(state.read);
  return state.items.filter(i => !read.has(i.id)).length;
}
