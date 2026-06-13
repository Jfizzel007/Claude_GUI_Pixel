import { defineConfig } from 'vitest/config'

// Eigene Vitest-Config (electron.vite.config.ts ist für electron-vite, nicht für Tests).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts']
  }
})
