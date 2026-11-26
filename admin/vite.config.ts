/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The admin app calls the API on the same origin. In development Vite proxies /api to the local API, so the
// admin refresh cookie (SameSite=Strict, Path=/api/admin/v1/auth) works exactly as it will in production
// behind the reverse proxy (AUTHENTICATION §3).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:5080', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
