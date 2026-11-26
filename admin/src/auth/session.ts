import { useSyncExternalStore } from 'react'
import type { components } from '../api/generated/admin'

export type AdminUser = components['schemas']['AdminUserResponse']

/**
 * Admin session state. The access token lives in memory only; the refresh token is an HttpOnly cookie the
 * browser sends to /api/admin/v1/auth/refresh and that scripts can never read (AUTHENTICATION §3).
 */
export interface SessionState {
  status: 'restoring' | 'signedOut' | 'signedIn'
  admin: AdminUser | null
  accessToken: string | null
}

let state: SessionState = { status: 'restoring', admin: null, accessToken: null }
const listeners = new Set<() => void>()

export const session = {
  get: (): SessionState => state,
  set(next: Partial<SessionState>) {
    state = { ...state, ...next }
    listeners.forEach(listener => listener())
  },
  signedIn(admin: AdminUser, accessToken: string) {
    session.set({ status: 'signedIn', admin, accessToken })
  },
  signedOut() {
    session.set({ status: 'signedOut', admin: null, accessToken: null })
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.get)
}

/** UI convenience only: the API enforces every permission on the server. */
export function hasPermission(admin: AdminUser | null, permission: string): boolean {
  return admin?.permissions.includes(permission) ?? false
}
