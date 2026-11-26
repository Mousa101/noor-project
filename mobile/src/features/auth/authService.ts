import { ApiProblem, NetworkError, api, authMiddleware } from '../../api/client';
import type { components } from '../../api/generated/mobile';
import { secureStore } from '../../shared/storage/secureStore';
import { useSession } from './sessionStore';

type MobileSession = components['schemas']['MobileSessionResponse'];

/** A failed auth call, carrying the stable API error code (or `network` / `unknown`). */
export class AuthError extends Error {
  constructor(
    public readonly code: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(code);
    this.name = 'AuthError';
  }
}

async function call<T>(request: () => Promise<{ data?: T; error?: unknown }>): Promise<T> {
  try {
    const { data, error } = await request();
    if (data) {
      return data;
    }
    const problem = (error ?? {}) as ApiProblem;
    throw new AuthError(problem.code ?? 'unknown', problem.errors);
  } catch (e) {
    if (e instanceof AuthError) {
      throw e;
    }
    throw new AuthError(e instanceof NetworkError ? 'network' : 'unknown');
  }
}

async function establish(session: MobileSession, remember: boolean) {
  if (remember) {
    await secureStore.saveRefreshToken(session.user.id, session.refreshToken);
  } else {
    await secureStore.clear();
  }

  useSession.getState().setRegistered({
    user: session.user,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
  });
}

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Rotates the refresh token (AUTHENTICATION §4.3). Concurrent callers share one request, because sending the
 * same refresh token twice would look like token theft to the server and end the session.
 */
export function refreshSession(): Promise<string | null> {
  refreshInFlight ??= (async () => {
    const refreshToken = useSession.getState().refreshToken ?? (await secureStore.readRefreshToken())?.refreshToken;
    if (!refreshToken) {
      return null;
    }

    try {
      const persisted = (await secureStore.readRefreshToken()) !== null;
      const session = await call(() => api.POST('/api/v1/auth/refresh', { body: { refreshToken } }));
      await establish(session, persisted);
      return session.accessToken;
    } catch (e) {
      // Offline: keep the user signed in and retry later. Rejected by the server: fall back to guest.
      if (!(e instanceof AuthError && e.code === 'network')) {
        await secureStore.clear();
        useSession.getState().setGuest();
      }
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

api.use(authMiddleware({ getAccessToken: () => useSession.getState().accessToken, refresh: refreshSession }));

export const authService = {
  async login(email: string, password: string, remember: boolean) {
    const session = await call(() => api.POST('/api/v1/auth/login', { body: { email, password } }));
    await establish(session, remember);
  },

  async register(displayName: string, email: string, password: string, remember: boolean) {
    const session = await call(() => api.POST('/api/v1/auth/register', { body: { email, password, displayName } }));
    await establish(session, remember);
  },

  /** Ends the session on the server when possible; local sign-out always succeeds (AUTHENTICATION §4.6). */
  async logout() {
    try {
      await api.POST('/api/v1/auth/logout');
    } catch {
      // Offline logout: the server session expires on its own; the device forgets it now.
    }
    await secureStore.clear();
    useSession.getState().setGuest();
  },

  /** On launch: resume a remembered session, otherwise continue as a guest. Never blocks on the network. */
  async restore() {
    const stored = await secureStore.readRefreshToken();
    if (!stored) {
      useSession.getState().setGuest();
      return;
    }

    useSession.setState({ refreshToken: stored.refreshToken });
    const token = await refreshSession();
    if (!token && useSession.getState().status === 'restoring') {
      // Offline at launch: let the app open; the session resumes on the next successful refresh.
      useSession.getState().setGuest();
      useSession.setState({ refreshToken: stored.refreshToken });
    }
  },
};
