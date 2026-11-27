import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import type { GeoPoint } from '../prayer/engine';

export interface SavedLocation extends GeoPoint {
  source: 'gps' | 'manual';
  /** GeoNames id of the chosen city, or of the nearest listed city for a GPS fix. */
  cityId: number | null;
  /**
   * IANA zone for "today" in prayer calculations. Null for GPS: the user is physically there, so the device
   * zone applies. A manually chosen city carries its own zone.
   */
  timeZone: string | null;
  savedAt: string;
}

interface LocationState {
  location: SavedLocation | null;
  setLocation: (location: Omit<SavedLocation, 'savedAt'>) => void;
  clear: () => void;
}

/**
 * The user's location for prayer times and Qibla. Stored on this device only and never sent to the server
 * (screen 32: "تتم المعالجة محلياً ولا يتم مشاركتها أو حفظها خارج جهازك أبداً").
 */
export const useLocation = create<LocationState>()(
  persist(
    set => ({
      location: null,
      setLocation: location => set({ location: { ...location, savedAt: new Date().toISOString() } }),
      clear: () => set({ location: null }),
    }),
    { name: 'noor.location.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
