import { Spin } from 'antd'
import { Navigate, Outlet, type RouteObject } from 'react-router'
import { LoginPage } from '../auth/LoginPage'
import { useSession } from '../auth/session'
import { AdminLayout } from './AdminLayout'
import { DashboardPage, PendingSectionPage } from './pages'

/** Only signed-in admins (password + MFA completed) reach the layout. */
// eslint-disable-next-line react-refresh/only-export-components -- route guard is private to this module
function RequireAdmin() {
  const { status } = useSession()
  if (status === 'restoring') {
    return <Spin fullscreen tip="جارٍ التحميل…" />
  }
  return status === 'signedIn' ? <Outlet /> : <Navigate to="/login" replace />
}

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAdmin />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: ':section', element: <PendingSectionPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]

