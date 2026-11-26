import { afterEach, describe, expect, it, vi } from 'vitest'
import { authMiddleware } from './client'

type Hook = (args: { request: Request; response?: Response }) => unknown
const run = (hook: unknown, args: { request: Request; response?: Response }) => (hook as Hook)(args)

describe('authMiddleware', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('never attaches the access token to sign-in or refresh calls', async () => {
    const middleware = authMiddleware({ getAccessToken: () => 'access', refresh: vi.fn() })

    const out = (await run(middleware.onRequest, {
      request: new Request('http://admin.test/api/admin/v1/auth/refresh', { method: 'POST' }),
    })) as Request

    expect(out.headers.get('Authorization')).toBeNull()
  })

  it('refreshes once and retries after a 401', async () => {
    const refresh = vi.fn().mockResolvedValue('fresh')
    const retried = new Response('{}', { status: 200 })
    const fetchMock = vi.fn().mockResolvedValue(retried)
    vi.stubGlobal('fetch', fetchMock)
    const middleware = authMiddleware({ getAccessToken: () => 'stale', refresh })

    const request = (await run(middleware.onRequest, { request: new Request('http://admin.test/api/admin/v1/auth/me') })) as Request
    const response = await run(middleware.onResponse, { request, response: new Response(null, { status: 401 }) })

    expect(response).toBe(retried)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect((fetchMock.mock.calls[0][0] as Request).headers.get('Authorization')).toBe('Bearer fresh')
  })
})
