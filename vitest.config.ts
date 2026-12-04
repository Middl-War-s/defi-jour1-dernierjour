import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // same "@/" alias as tsconfig.json
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  // tsconfig keeps JSX for Next.js; the tests need it compiled
  oxc: { jsx: { runtime: 'automatic' } },
})
