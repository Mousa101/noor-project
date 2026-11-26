import { create } from 'zustand';
import type { components } from '../../api/generated/mobile';

export type User = components['schemas']['UserResponse'];

/**
 * `restoring` only while the app starts. A guest has no server identity at all (ADR-004): no token, no id.
 * A registered user's access token is kept in memory only; the refresh token lives in the keychain.
 */
export type SessionStatus = 'restoring' | 'guest' | 'registered';

interface SessionState {
  status: SessionStatus;
  user: User | null;
  accessToken: string | null;
  /** In-memory copy for the current run, used when "remember me" was off and nothing was persisted. */
  refreshToken: string | null;
  setRegistered: (session: { user: User; accessToken: string; refreshToken: string }) => void;
  setGuest: () => void;
}

export const useSession = create<SessionState>()(set => ({
  status: 'restoring',
  user: null,
  accessToken: null,
  refreshToken: null,
  setRegistered: ({ user, accessToken, refreshToken }) =>
    set({ status: 'registered', user, accessToken, refreshToken }),
  setGuest: () => set({ status: 'guest', user: null, accessToken: null, refreshToken: null }),
}));
