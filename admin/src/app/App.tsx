import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider } from 'antd'
import arEG from 'antd/locale/ar_EG'
import { useEffect, useState } from 'react'
import { RouterProvider, createBrowserRouter } from 'react-router'
import { adminAuth } from '../auth/authService'
import { routes } from './routes'
import { adminTheme } from './theme'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })

type Router = ReturnType<typeof createBrowserRouter>

/** `router` is injectable for tests (memory router); the browser router is created once per app instance. */
export function App({ router: injected }: { router?: Router }) {
  const [router] = useState<Router>(() => injected ?? createBrowserRouter(routes))

  useEffect(() => {
    void adminAuth.restore()
  }, [])

  return (
    <ConfigProvider direction="rtl" locale={arEG} theme={adminTheme}>
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}
