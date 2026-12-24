import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const api = process.env.API_PROXY || 'http://localhost:5000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // One origin in development too, so cookies and live updates work as in production
    proxy: {
      '/api': api,
      '/socket.io': { target: api, ws: true },
    },
  },
})
