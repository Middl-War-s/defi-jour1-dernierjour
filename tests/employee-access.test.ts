// The new employee's own access: what their account can reach in the database, and the server
// route that creates it (Supabase and SMTP replaced by fakes: nothing is sent).
import { NextRequest } from 'next/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { asUser, createDb, createUser, rpc } from '../scripts/local-backend/db.mjs'

const fake = vi.hoisted(() => ({
  caller: 'admin' as string | null,
  employee: {} as Record<string, unknown>,
  accountStatus: 'created',
  inviteError: null as { code: string } | null,
  linkError: null as { message: string } | null,
  generated: [] as Record<string, unknown>[],
  linked: [] as Record<string, unknown>[],
  deleted: [] as string[],
  mails: [] as Record<string, string>[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: fake.caller ? { id: 'caller' } : null } }) },
    from: (table: string) => {
      const row: Record<string, unknown> = {
        profiles: { role: fake.caller, full_name: 'Marc Manager', email: 'm@test.local' },
        employees: fake.employee,
        onboardings: { id: 'o1', account_status: fake.accountStatus, it_requirements: { software: ['Microsoft 365'] } },
      }
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: row[table] }),
        then: (resolve: (v: unknown) => void) => resolve({ data: [{ item: 'Standard laptop' }] }),
      }
      return query
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        generateLink: async (args: Record<string, unknown>) => {
          fake.generated.push(args)
          return fake.inviteError ? { data: { user: null }, error: fake.inviteError } : { data: { user: { id: 'new-user' }, properties: { hashed_token: 'tok/en' } }, error: null }
        },
        deleteUser: async (id: string) => void fake.deleted.push(id),
      },
    },
    rpc: async (_name: string, args: Record<string, unknown>) => {
      fake.linked.push(args)
      return { error: fake.linkError }
    },
  }),
}))
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: async (m: Record<string, string>) => void fake.mails.push(m) }) } }))

import { POST } from '../app/api/employee-access/route'

const ID = '11111111-1111-1111-1111-111111111111'
const call = () => POST(new NextRequest('http://attacker.example/api/employee-access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ employeeId: ID }) }))

describe('access route', () => {
  beforeEach(() => {
    Object.assign(fake, { caller: 'admin', accountStatus: 'created', inviteError: null, linkError: null, generated: [], linked: [], deleted: [], mails: [] })
    fake.employee = { id: ID, first_name: 'Nora', last_name: '<b>New</b>', personal_email: 'nora@perso.test', work_email: 'nora@demo.fr', job_title: 'Engineer', start_date: '2027-01-04', user_id: null, manager_id: 'm' }
    vi.stubEnv('APP_URL', 'https://app.test/')
    vi.stubEnv('EMAIL_PROVIDER', 'brevo')
    for (const k of ['HOST', 'USER', 'PASS']) vi.stubEnv(`BREVO_SMTP_${k}`, 'x.test')
    vi.stubEnv('BREVO_SMTP_PORT', '587')
    vi.stubEnv('BREVO_MAIL_FROM', 'from@test.local')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('is for a signed-in administrator only', async () => {
    fake.caller = null
    expect((await call()).status).toBe(401)
    for (const role of ['rh', 'it', 'manager']) {
      fake.caller = role
      expect((await call()).status).toBe(403)
    }
    expect(fake.generated).toHaveLength(0)
  })

  it('e-mails the identifier, access, next steps and a one-time link, without any password', async () => {
    expect((await call()).status).toBe(200)
    expect(fake.generated[0]).toMatchObject({ type: 'invite', email: 'nora@perso.test' })
    expect(fake.linked[0]).toMatchObject({ p_employee: ID, p_user: 'new-user', p_actor: 'caller' })
    const mail = fake.mails[0]
    expect(mail.to).toBe('nora@perso.test')
    for (const part of ['nora@perso.test', 'Microsoft 365', 'Standard laptop', 'Prochaines étapes', 'https://app.test/welcome#token_hash=tok%2Fen&type=invite']) expect(mail.text).toContain(part)
    expect(mail.text).not.toContain('attacker.example')
    expect(Object.keys(fake.generated[0])).not.toContain('password')
  })

  it('creates nothing before approval, and removes the login if it cannot be linked', async () => {
    fake.accountStatus = 'pending'
    expect((await call()).status).toBe(409)
    expect(fake.generated).toHaveLength(0)
    fake.accountStatus = 'created'
    fake.linkError = { message: 'refused' }
    expect((await call()).status).toBe(409)
    expect(fake.deleted).toEqual(['new-user'])
    expect(fake.mails).toHaveLength(0)
  })

  it('does not take over an existing account', async () => {
    fake.inviteError = { code: 'email_exists' }
    expect((await call()).status).toBe(409)
    expect(fake.linked).toHaveLength(0)
  })
})

describe('access in the database', () => {
  let db: Awaited<ReturnType<typeof createDb>>
  const u: Record<string, string> = {}
  let employeeId: string
  let caseId: string
  const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0] as T
  const value = async <T>(who: string, name: string, args: Record<string, unknown> = {}) => (await rpc(db, who, name, args)).rows[0] as Record<string, T>
  const link = (employee: string, user: string) => db.query('select link_employee_account($1, $2, $3)', [employee, user, u.admin])

  beforeAll(async () => {
    db = await createDb()
    for (const role of ['rh', 'it', 'manager', 'admin']) u[role] = await createUser(db, { email: `${role}@acc.test`, name: `Staff ${role}`, role })
    u.nora = await createUser(db, { email: 'nora.zzyzx@perso.test', name: 'Nora Zzyzx' })
    u.stranger = await createUser(db, { email: 'stranger@perso.test', name: 'Stranger' })
    const start = (await one<{ d: string }>('select (app_today() + 10)::text as d')).d
    caseId = (await value<string>(u.rh, 'create_onboarding', { p: { firstName: 'Nora', lastName: 'Zzyzx', email: 'nora.zzyzx@perso.test', title: 'Engineer', department: 'Engineering', employmentType: 'Permanent (CDI)', startDate: start, managerId: u.manager, location: 'Lyon', it: { emailAccount: true, software: ['Microsoft 365'] } } })).create_onboarding
    employeeId = (await one<{ employee_id: string }>('select employee_id from onboardings where id = $1', [caseId])).employee_id
  }, 60_000)

  it('is linked by the server only, after approval, and never to a staff account', async () => {
    await expect(link(employeeId, u.nora)).rejects.toThrow(/not been approved/)
    const request = (await value<string>(u.it, 'request_account', { p_case: caseId })).request_account
    await rpc(db, u.admin, 'decide_account_request', { p_request: request, p_approve: true })
    await expect(rpc(db, u.admin, 'link_employee_account', { p_employee: employeeId, p_user: u.nora, p_actor: u.admin })).rejects.toThrow(/permission denied/)
    await expect(link(employeeId, u.manager)).rejects.toThrow(/cannot be used/)
    await link(employeeId, u.nora)
    await link(employeeId, u.nora) // sending a new link does not duplicate the steps
    await expect(link(employeeId, u.stranger)).rejects.toThrow(/another account/)
    expect(await one('select count(*)::int as n from employee_steps where employee_id = $1', [employeeId])).toEqual({ n: 5 })
  })

  it('shows the new employee their own arrival and nothing else', async () => {
    const mine = (await value<{ identifier: string; steps: { id: string; done: boolean }[]; software: string[] }>(u.nora, 'my_onboarding')).my_onboarding
    expect(mine.identifier).toBe('nora.zzyzx@perso.test')
    expect(mine.software).toEqual(['Microsoft 365'])
    const tables = (await db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`)).rows
    const readable = await asUser(db, u.nora, async (tx) => {
      const out: string[] = []
      for (const { tablename } of tables) if ((await tx.query(`select 1 from public.${tablename} limit 1`)).rows.length) out.push(tablename)
      return out
    })
    expect(readable).toEqual(['profiles']) // their own only
    expect(await asUser(db, u.nora, async (tx) => (await tx.query('select id from profiles')).rows)).toEqual([{ id: u.nora }])
    await expect(rpc(db, u.nora, 'create_accounts', { p_case: caseId })).rejects.toThrow(/permission denied/)
    await expect(rpc(db, u.nora, 'pause_onboarding', { p_case: caseId, p_reason: 'x' })).rejects.toThrow(/not allowed/)

    await rpc(db, u.nora, 'set_my_step', { p_step: mine.steps[0].id, p_done: true })
    await expect(rpc(db, u.stranger, 'set_my_step', { p_step: mine.steps[0].id, p_done: false })).rejects.toThrow(/not found/)
    expect((await value(u.stranger, 'my_onboarding')).my_onboarding).toBeNull()
  })

  it('ends when the accounts are closed, and disappears with anonymisation', async () => {
    await db.query('update employees set start_date = app_today() - 30 where id = $1', [employeeId])
    const today = (await one<{ d: string }>('select app_today()::text as d')).d
    const departure = (await value<string>(u.rh, 'declare_departure', { p: { employeeId, departureDate: today, reason: 'Resignation', hrId: u.rh, itId: u.it, managerId: u.manager, notes: '' } })).declare_departure
    expect((await value(u.nora, 'my_onboarding')).my_onboarding).not.toBeNull()
    await db.query(`update offboardings set account_closed_at = now() - interval '3 years' where id = $1`, [departure])
    expect((await value(u.nora, 'my_onboarding')).my_onboarding).toBeNull()

    await rpc(db, u.admin, 'anonymize_employee', { p_case: departure, p_confirm: 'Nora Zzyzx' })
    expect(await one('select count(*)::int as n from auth.users where id = $1', [u.nora])).toEqual({ n: 0 })
    expect(await one('select count(*)::int as n from employee_steps where employee_id = $1', [employeeId])).toEqual({ n: 0 })
    const tables = (await db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`)).rows
    const left: string[] = []
    for (const { tablename } of tables) if ((await db.query(`select 1 from public.${tablename} x where x::text ilike '%zzyzx%'`)).rows.length) left.push(tablename)
    expect(left).toEqual([])
  })
})
