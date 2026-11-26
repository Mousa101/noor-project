# NOOR admin

React 19 + TypeScript, Vite, Ant Design 6 (RTL, Arabic locale, D-10), React Router, TanStack Query, openapi-fetch.
A separate web app for NOOR staff that talks to `/api/admin/v1` (ADR-003).

> There are **no approved admin designs yet** (docs/UI_MAPPING.md §5.1). This is a shell: sign-in, layout and
> permission-aware navigation built from stock Ant Design components with the brand tokens. Feature screens are
> built only after their designs are approved (Phase 5–6).

## Sign-in model
1. Email + password → the API returns an MFA step (`setup` on first sign-in, `verify` afterwards).
2. First sign-in: scan the QR code with an authenticator app (or type the key), then enter the 6-digit code.
3. The access token is kept in memory only. The refresh token is an HttpOnly, Secure, SameSite=Strict cookie scoped
   to `/api/admin/v1/auth` that scripts cannot read. Refresh requests carry `X-Noor-Admin: 1` (CSRF defence).
4. Navigation shows only sections the admin's permissions allow. The API enforces the same rules on every request.

## Run locally
```bash
# API on http://localhost:5080 (see backend/README.md). For a first Super Admin, register an account through
# /api/v1/auth/register, then start the API once with Identity__Bootstrap__SuperAdminEmail=<that email>.
npm install
npm run dev          # http://localhost:5173 (proxies /api → :5080, so the cookie works same-origin)
```
If port 5173 is taken, run `npx vite --port 5174`.

## Scripts
| Script | Purpose |
|---|---|
| `npm run verify` | oxlint, `tsc -b`, Vitest (what CI runs) |
| `npm run api:export` / `npm run api:generate` | Refresh `src/api/generated/admin.d.ts` from a running API |

## Deployment note
Serve the built app and the API from the **same origin** (for example `admin.noor.app` with `/api` reverse-proxied),
because the refresh cookie is SameSite=Strict and path-scoped.
