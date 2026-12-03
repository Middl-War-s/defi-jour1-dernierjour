// The row types the app reads must match the migrated database, and the screens' data
// mapping must work on real rows.
import { beforeAll, describe, expect, it } from 'vitest'
import { asUser, createDb, createUser } from '../scripts/local-backend/db.mjs'
import { COLUMNS, type Database, type Table } from '../lib/data/database'
import { toState } from '../lib/data/mappers'

let db: Awaited<ReturnType<typeof createDb>>

beforeAll(async () => {
  db = await createDb()
}, 60_000)

describe('schema', () => {
  it('has every column the app reads', async () => {
    const { rows } = await db.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns where table_schema = 'public'`,
    )
    const known = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`))
    const missing = Object.entries(COLUMNS).flatMap(([table, cols]) => cols.filter((c) => !known.has(`${table}.${c}`)).map((c) => `${table}.${c}`))
    expect(missing).toEqual([])
  })

  it('has row-level security on every table the app reads', async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind = 'r' and not relrowsecurity`,
    )
    const open = rows.map((r) => r.relname).filter((t) => t in COLUMNS)
    expect(open).toEqual([])
  })

  it('maps what a signed-in user can read into the app state', async () => {
    const admin = await createUser(db, { email: 'schema-admin@test.local', name: 'Ada Admin', role: 'admin' })
    const tables = Object.keys(COLUMNS) as Table[]
    const data = await asUser(db, admin, async (tx) => {
      const out: Record<string, unknown[]> = {}
      // as JSON, the shape the API returns (dates are strings)
      const read = async (sql: string) => (await tx.query<{ data: unknown[] }>(`select coalesce(json_agg(row_to_json(t)), '[]'::json) as data from (${sql}) t`)).rows[0].data
      for (const t of tables) out[t] = await read(`select ${COLUMNS[t].join(', ')} from ${t} order by id`)
      out.inventory = await read('select * from equipment_availability()')
      return out
    })
    const state = toState(data as unknown as Database, { userId: admin, role: 'admin', device: { theme: 'system', sidebarCollapsed: false }, photos: new Map() })
    expect(state.users.map((u) => u.id)).toContain(admin)
    expect(state.settings.emailRetentionDays).toBeGreaterThan(0)
  })
})
