import * as Keychain from 'react-native-keychain';
import { authService, refreshSession } from '../authService';
import { useSession } from '../sessionStore';

const session = (n: number) => ({
  accessToken: `access-${n}`,
  accessTokenExpiresAt: '2026-01-01T00:00:00Z',
  refreshToken: `refresh-${n}`,
  refreshTokenExpiresAt: '2026-03-01T00:00:00Z',
  user: { id: 'user-1', email: 'a@noor.app', displayName: 'A', emailConfirmed: false },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('authService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await Keychain.resetGenericPassword();
    useSession.setState({ status: 'restoring', user: null, accessToken: null, refreshToken: null });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('starts as a guest when nothing is remembered, without any network call', async () => {
    globalThis.fetch = jest.fn();

    await authService.restore();

    expect(useSession.getState().status).toBe('guest');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('login with "remember me" stores the refresh token in the keychain', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(json(200, session(1)));

    await authService.login('a@noor.app', 'password-123', true);

    expect(useSession.getState()).toMatchObject({ status: 'registered', accessToken: 'access-1' });
    expect(await Keychain.getGenericPassword()).toMatchObject({ password: 'refresh-1' });
  });

  it('login without "remember me" keeps the session in memory only', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(json(200, session(1)));

    await authService.login('a@noor.app', 'password-123', false);

    expect(useSession.getState().status).toBe('registered');
    expect(await Keychain.getGenericPassword()).toBe(false);
  });

  it('surfaces the stable API error code', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(json(401, { status: 401, code: 'auth.invalid_credentials' }));

    await expect(authService.login('a@noor.app', 'wrong', true)).rejects.toMatchObject({ code: 'auth.invalid_credentials' });
  });

  it('reports transport failures as "network"', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));

    await expect(authService.login('a@noor.app', 'x', true)).rejects.toMatchObject({ code: 'network' });
  });

  it('shares one refresh between concurrent callers (a reused token would end the session)', async () => {
    globalThis.fetch = jest.fn().mockResolvedValueOnce(json(200, session(1))).mockResolvedValueOnce(json(200, session(2)));
    await authService.login('a@noor.app', 'password-123', true);

    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);

    expect(a).toBe('access-2');
    expect(b).toBe('access-2');
    expect(globalThis.fetch).toHaveBeenCalledTimes(2); // one login + one refresh
    expect(await Keychain.getGenericPassword()).toMatchObject({ password: 'refresh-2' });
  });

  it('falls back to guest when the server rejects the remembered session', async () => {
    await Keychain.setGenericPassword('user-1', 'revoked');
    globalThis.fetch = jest.fn().mockResolvedValue(json(401, { status: 401, code: 'auth.refresh_token_reused' }));

    await authService.restore();

    expect(useSession.getState().status).toBe('guest');
    expect(await Keychain.getGenericPassword()).toBe(false);
  });

  it('logout returns to guest even when offline', async () => {
    globalThis.fetch = jest.fn().mockResolvedValueOnce(json(200, session(1))).mockRejectedValue(new TypeError('offline'));
    await authService.login('a@noor.app', 'password-123', true);

    await authService.logout();

    expect(useSession.getState().status).toBe('guest');
    expect(await Keychain.getGenericPassword()).toBe(false);
  });
});
