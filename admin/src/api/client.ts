import createClient, { type Middleware } from 'openapi-fetch'
import type { paths } from './generated/admin'

/** RFC 9457 problem details with NOOR's stable `code` extension. */
export interface ApiProblem {
  status?: number
  title?: string
  detail?: string
  code?: string
  errors?: Record<string, string[]>
}

/** Header required on the cookie-authenticated refresh call (CSRF defence, ADR-020). */
export const CSRF_HEADER = 'X-Noor-Admin'

const PUBLIC_PATHS = [
  '/api/admin/v1/auth/login',
  '/api/admin/v1/auth/mfa/setup',
  '/api/admin/v1/auth/mfa/verify',
  '/api/admin/v1/auth/refresh',
]

export interface AuthHooks {
  getAccessToken: () => string | null
  /** Single-flight refresh. Resolves to the new access token, or null when the session is over. */
  refresh: () => Promise<string | null>
}

/** Adds the bearer token and, on a 401, refreshes once and retries the original request. */
export function authMiddleware(hooks: AuthHooks): Middleware {
  const retries = new WeakMap<Request, Request>()

  return {
    onRequest({ request }) {
      if (PUBLIC_PATHS.includes(new URL(request.url).pathname)) {
        return request
      }
      const token = hooks.getAccessToken()
      if (token) {
        request.headers.set('Authorization', `Bearer ${token}`)
        retries.set(request, request.clone())
      }
      return request
    },
    async onResponse({ request, response }) {
      const retry = retries.get(request)
      retries.delete(request)
      if (response.status !== 401 || !retry) {
        return response
      }
      const token = await hooks.refresh()
      if (!token) {
        return response
      }
      retry.headers.set('Authorization', `Bearer ${token}`)
      return fetch(retry)
    },
  }
}

/** Same-origin API client: Vite proxies /api in development; a reverse proxy does it in production. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  credentials: 'same-origin',
  fetch: request => fetch(request),
})
