// npm run local — starts the LOCAL TEST BACKEND and the app pointed at it.
// The real Supabase project is never contacted: the app receives the local URL and keys through
// its environment, which take precedence over any .env file.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ANON_KEY, SERVICE_KEY, db, startAutomations, startServer } from './server.mjs'
import { seed } from './seed.mjs'

const PORT = Number(process.env.LOCAL_BACKEND_PORT ?? 54321)
const ROOT = join(process.cwd(), '.local-db')

if (await seed(db, ROOT)) console.log('Local test data created. Test accounts: .local-db/test-accounts.txt')
await startServer(PORT)
startAutomations()
// For local scripts and tests only (git-ignored folder).
writeFileSync(join(ROOT, 'local.env'), `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${PORT}
NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}
`)
console.log(`Local test backend on http://127.0.0.1:${PORT} (not for production)`)

if (!process.argv.includes('--backend-only')) {
  const next = spawn(process.execPath, [join('node_modules', 'next', 'dist', 'bin', 'next'), process.argv.includes('--prod') ? 'start' : 'dev', '-p', process.env.PORT ?? '3000'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORT}`,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    },
  })
  next.on('exit', (code) => process.exit(code ?? 0))
}
