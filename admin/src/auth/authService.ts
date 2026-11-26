import { type ApiProblem, CSRF_HEADER, api, authMiddleware } from '../api/client'
import type { components } from '../api/generated/admin'
import { session } from './session'

type AdminSession = components['schemas']['AdminSessionResponse']
export type MfaSetup = components['schemas']['AdminMfaSetup']

/** Second step of sign-in: enrol an authenticator first (`setup`) or enter a code (`verify`). */
export interface PasswordStepResult {
  stage: 'setup' | 'verify'
  mfaToken: string
}

/** A failed auth call carrying the API's stable error code, or `network` / `unknown`. */
export class AdminAuthError extends Error {
  readonly code: string

  constructor(code: string) {
    super(code)
    this.name = 'AdminAuthError'
    this.code = code
  }
}

async function call<T>(request: () => Promise<{ data?: T; error?: unknown }>): Promise<T> {
  let result: { data?: T; error?: unknown }
  try {
    result = await request()
  } catch {
    throw new AdminAuthError('network')
  }
  if (result.data !== undefined) {
    return result.data
  }
  throw new AdminAuthError((result.error as ApiProblem | undefined)?.code ?? 'unknown')
}

function establish(result: AdminSession): string {
  session.signedIn(result.admin, result.accessToken)
  return result.accessToken
}

let refreshInFlight: Promise<string | null> | null = null

/** Rotates the HttpOnly refresh cookie. Concurrent callers share one request (a replay would end the session). */
export function refreshSession(): Promise<string | null> {
  refreshInFlight ??= (async () => {
    try {
      return establish(await call(() => api.POST('/api/admin/v1/auth/refresh', { headers: { [CSRF_HEADER]: '1' } })))
    } catch {
      session.signedOut()
      return null
    }
  })().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

api.use(authMiddleware({ getAccessToken: () => session.get().accessToken, refresh: refreshSession }))

export const adminAuth = {
  /** On page load: resume the session from the refresh cookie, if any. */
  async restore(): Promise<void> {
    await refreshSession()
  },

  async signInWithPassword(email: string, password: string): Promise<PasswordStepResult> {
    const result = await call(() => api.POST('/api/admin/v1/auth/login', { body: { email, password } }))
    return { stage: result.stage === 'setup' ? 'setup' : 'verify', mfaToken: result.mfaToken }
  },

  async startAuthenticatorSetup(mfaToken: string): Promise<MfaSetup> {
    return call(() => api.POST('/api/admin/v1/auth/mfa/setup', { body: { mfaToken } }))
  },

  async verifyCode(mfaToken: string, code: string): Promise<void> {
    establish(await call(() => api.POST('/api/admin/v1/auth/mfa/verify', { body: { mfaToken, code } })))
  },

  async signOut(): Promise<void> {
    try {
      await api.POST('/api/admin/v1/auth/logout')
    } catch {
      // Offline: the server session expires on its own; this browser forgets it now.
    }
    session.signedOut()
  },
}
