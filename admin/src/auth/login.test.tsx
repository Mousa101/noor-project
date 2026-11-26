import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../app/App'
import { routes } from '../app/routes'
import { session } from './session'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const admin = {
  id: '01a2195a-0000-7000-8000-000000000001',
  email: 'moderator@noor.test',
  displayName: 'مشرف تجريبي',
  roles: ['ContentModerator'],
  permissions: ['appeals.review', 'reports.review', 'shorts.review'],
}

/** Routes fetch calls by path so the order of calls does not matter. */
function mockApi(handlers: Record<string, (request: Request) => Response | Promise<Response>>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
    const request = input instanceof Request ? input : new Request(input)
    const handler = handlers[new URL(request.url).pathname]
    return handler ? handler(request) : json(404, { status: 404 })
  })
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<App router={router} />)
  return router
}

describe('admin sign-in', () => {
  beforeEach(() => {
    session.set({ status: 'restoring', admin: null, accessToken: null })
  })

  it('sends signed-out visitors to the login page', async () => {
    mockApi({ '/api/admin/v1/auth/refresh': () => json(401, { status: 401, code: 'auth.invalid_refresh_token' }) })

    const router = renderAt('/moderation')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(await screen.findByRole('heading', { name: 'لوحة إدارة نُور' })).toBeInTheDocument()
  })

  it('resumes a session from the refresh cookie, sending the CSRF header', async () => {
    const fetchSpy = mockApi({
      '/api/admin/v1/auth/refresh': () => json(200, { accessToken: 'access', accessTokenExpiresAt: '2026-01-01T00:00:00Z', admin }),
    })

    renderAt('/')

    expect(await screen.findByTestId('admin-name')).toHaveTextContent(admin.displayName)
    const refreshRequest = fetchSpy.mock.calls[0][0] as Request
    expect(refreshRequest.headers.get('X-Noor-Admin')).toBe('1')
  })

  it('enrols an authenticator on first sign-in, then shows only permitted sections', async () => {
    const user = userEvent.setup()
    mockApi({
      '/api/admin/v1/auth/refresh': () => json(401, { status: 401 }),
      '/api/admin/v1/auth/login': () => json(200, { stage: 'setup', mfaToken: 'mfa-token' }),
      '/api/admin/v1/auth/mfa/setup': () =>
        json(200, { sharedKey: 'ABCD EFGH IJKL', authenticatorUri: 'otpauth://totp/NOOR%20Admin:m?secret=ABCDEFGHIJKL' }),
      '/api/admin/v1/auth/mfa/verify': async request => {
        const body = (await request.json()) as { mfaToken: string; code: string }
        return body.code === '123456'
          ? json(200, { accessToken: 'access', accessTokenExpiresAt: '2026-01-01T00:00:00Z', admin })
          : json(401, { status: 401, code: 'auth.invalid_mfa_code' })
      },
    })

    renderAt('/login')
    await user.type(await screen.findByLabelText('البريد الإلكتروني'), admin.email)
    await user.type(screen.getByLabelText('كلمة المرور'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: /متابعة/ }))

    expect(await screen.findByTestId('mfa-shared-key')).toHaveTextContent('ABCD EFGH IJKL')

    await user.type(screen.getByLabelText('رمز التحقق'), '000000')
    await user.click(screen.getByRole('button', { name: /تسجيل الدخول/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('رمز التحقق غير صحيح.')

    await user.clear(screen.getByLabelText('رمز التحقق'))
    await user.type(screen.getByLabelText('رمز التحقق'), '123456')
    await user.click(screen.getByRole('button', { name: /تسجيل الدخول/ }))

    expect(await screen.findByTestId('admin-name')).toHaveTextContent(admin.displayName)
    const menu = screen.getByRole('menu', { name: 'أقسام لوحة الإدارة' })
    expect(menu).toHaveTextContent('مراجعة المقاطع')
    expect(menu).toHaveTextContent('البلاغات')
    expect(menu).not.toHaveTextContent('الأدوار والصلاحيات')
    expect(menu).not.toHaveTextContent('المستخدمون')
  })

  it('does not reveal whether an account exists', async () => {
    const user = userEvent.setup()
    mockApi({
      '/api/admin/v1/auth/refresh': () => json(401, { status: 401 }),
      '/api/admin/v1/auth/login': () => json(401, { status: 401, code: 'auth.invalid_credentials' }),
    })

    renderAt('/login')
    await user.type(await screen.findByLabelText('البريد الإلكتروني'), 'someone@noor.test')
    await user.type(screen.getByLabelText('كلمة المرور'), 'whatever-password')
    await user.click(screen.getByRole('button', { name: /متابعة/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('البريد الإلكتروني أو كلمة المرور غير صحيحة.')
  })

  it('redirects away from a section the admin lacks permission for', async () => {
    mockApi({
      '/api/admin/v1/auth/refresh': () => json(200, { accessToken: 'access', accessTokenExpiresAt: '2026-01-01T00:00:00Z', admin }),
    })

    const router = renderAt('/roles')

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
