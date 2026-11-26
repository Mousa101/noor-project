import { authMiddleware } from '../client';

type Hook = (args: { request: Request; response?: Response }) => Promise<unknown> | unknown;

const run = (hook: unknown, args: { request: Request; response?: Response }) => (hook as Hook)(args);

describe('authMiddleware', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('sends no Authorization header for guests', async () => {
    const middleware = authMiddleware({ getAccessToken: () => null, refresh: jest.fn() });
    const request = new Request('http://api.test/api/v1/quran/surahs');

    const out = (await run(middleware.onRequest, { request })) as Request;

    expect(out.headers.get('Authorization')).toBeNull();
  });

  it('never attaches tokens to the public auth endpoints', async () => {
    const middleware = authMiddleware({ getAccessToken: () => 'access', refresh: jest.fn() });
    const request = new Request('http://api.test/api/v1/auth/refresh', { method: 'POST' });

    const out = (await run(middleware.onRequest, { request })) as Request;

    expect(out.headers.get('Authorization')).toBeNull();
  });

  it('refreshes once and retries the request after a 401', async () => {
    const refresh = jest.fn().mockResolvedValue('new-access');
    const middleware = authMiddleware({ getAccessToken: () => 'old-access', refresh });
    const retried = new Response('{}', { status: 200 });
    globalThis.fetch = jest.fn().mockResolvedValue(retried);

    const request = (await run(middleware.onRequest, {
      request: new Request('http://api.test/api/v1/auth/logout', { method: 'POST' }),
    })) as Request;
    const response = await run(middleware.onResponse, { request, response: new Response(null, { status: 401 }) });

    expect(request.headers.get('Authorization')).toBe('Bearer old-access');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(response).toBe(retried);
    const retryRequest = (globalThis.fetch as jest.Mock).mock.calls[0][0] as Request;
    expect(retryRequest.headers.get('Authorization')).toBe('Bearer new-access');
  });

  it('returns the 401 when the session cannot be refreshed', async () => {
    const middleware = authMiddleware({ getAccessToken: () => 'old-access', refresh: jest.fn().mockResolvedValue(null) });
    globalThis.fetch = jest.fn();
    const unauthorized = new Response(null, { status: 401 });

    const request = (await run(middleware.onRequest, {
      request: new Request('http://api.test/api/v1/auth/logout', { method: 'POST' }),
    })) as Request;
    const response = await run(middleware.onResponse, { request, response: unauthorized });

    expect(response).toBe(unauthorized);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
