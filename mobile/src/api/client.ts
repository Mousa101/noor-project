import createClient, { Middleware } from 'openapi-fetch';
import { config } from '../shared/config/config';
import type { paths } from './generated/mobile';

/** Problem details as returned by the NOOR API (RFC 9457 + stable `code`). */
export interface ApiProblem {
  status?: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

/** Thrown for transport failures (offline, timeout), as opposed to API problems. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Network request failed');
    this.name = 'NetworkError';
    this.cause = cause;
  }
}

export interface AuthHooks {
  /** Current access token, if the user is registered and signed in. */
  getAccessToken: () => string | null;
  /** Refreshes the session once (single-flight). Resolves to the new access token or null. */
  refresh: () => Promise<string | null>;
}

const PUBLIC_AUTH_PATHS = ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/refresh', '/api/v1/auth/external/google'];

/**
 * Adds the bearer token to registered-user requests and, on a 401, refreshes once and retries the request.
 * Guests simply send no token: public endpoints never require one.
 */
export function authMiddleware(hooks: AuthHooks): Middleware {
  const pendingRetries = new WeakMap<Request, Request>();

  return {
    onRequest({ request }) {
      const path = new URL(request.url).pathname;
      if (PUBLIC_AUTH_PATHS.includes(path)) {
        return request;
      }

      const token = hooks.getAccessToken();
      if (token) {
        request.headers.set('Authorization', `Bearer ${token}`);
        pendingRetries.set(request, request.clone());
      }

      return request;
    },

    async onResponse({ request, response }) {
      const retry = pendingRetries.get(request);
      pendingRetries.delete(request);
      if (response.status !== 401 || !retry) {
        return response;
      }

      const token = await hooks.refresh();
      if (!token) {
        return response;
      }

      retry.headers.set('Authorization', `Bearer ${token}`);
      return fetch(retry);
    },
  };
}

function fetchWithTimeout(input: Request): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  return fetch(new Request(input, { signal: controller.signal }))
    .catch(error => {
      throw new NetworkError(error);
    })
    .finally(() => clearTimeout(timer));
}

export const api = createClient<paths>({ baseUrl: config.apiBaseUrl, fetch: fetchWithTimeout });
