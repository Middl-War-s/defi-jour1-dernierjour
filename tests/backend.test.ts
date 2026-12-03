// Permissions and both workflows, run against the real migrations on embedded Postgres.
import { beforeAll, describe, expect, it } from 'vitest'
import { asUser, createDb, createUser, rpc } from '../scripts/local-backend/db.mjs'

type Db = Awaited<ReturnType<typeof createDb>>
let db: Db
const u: Record<'hr' | 'it' | 'manager' | 'manager2' | 'admin' | 'nobody', string> = {} as never

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0] as T
const all = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[]
const call = async (who: string, name: string, args: Record<string, unknown> = {}) => {
  const res = await rpc(db, who, name, args)
  return (res.rows[0] as Record<string, unknown> | undefined)?.[name] as string
}
const refused = (who: string | null, name: string, args: Record<string, unknown>, message = /not allowed|permission denied/i) =>
  expect(rpc(db, who as string, name, args)).rejects.toThrow(message)

const day = async (offset: number) => (await one<{ d: string }>('select (app_today() + $1::int)::text as d', [offset])).d

async function request(email: string, extra: Record<string, unknown> = {}) {
  return {
    firstName: 'Lina', lastName: 'Perrin', email, phone: '+33 6 12 34 56 78', title: 'Frontend Developer', department: 'Engineering',
    employmentType: 'Permanent (CDI)', startDate: await day(21), managerId: u.manager, location: 'Lyon, France',
    it: { laptop: true, laptopProfile: 'Developer', emailAccount: true, software: ['Microsoft 365'], equipment: ['Monitor'], permissions: [], notes: '' },
    ...extra,
  }
}

beforeAll(async () => {
  db = await createDb()
  u.hr = await createUser(db, { email: 'hr@test.local', name: 'Hana Ressources', role: 'rh' })
  u.it = await createUser(db, { email: 'it@test.local', name: 'Ivan Tech', role: 'it' })
  u.manager = await createUser(db, { email: 'm1@test.local', name: 'Marc Manager', role: 'manager' })
  u.manager2 = await createUser(db, { email: 'm2@test.local', name: 'Mona Other', role: 'manager' })
  u.admin = await createUser(db, { email: 'admin@test.local', name: 'Ada Admin', role: 'admin' })
  u.nobody = await createUser(db, { email: 'attacker@test.local', name: 'Mallory', metaRole: 'admin' })
}, 60_000)

describe('security', () => {
  it('ignores the role found in user-editable metadata', async () => {
    expect((await one<{ role: string | null }>('select role from profiles where id = $1', [u.nobody])).role).toBeNull()
    await refused(u.nobody, 'set_user_role', { p_user: u.nobody, p_role: 'admin' })
    const rows = await asUser(db, u.nobody, async (tx) => (await tx.query('select id from profiles')).rows)
    expect(rows).toHaveLength(1)
  })

  it('refuses anonymous callers and internal functions', async () => {
    await refused(null, 'create_onboarding', { p: {} })
    await refused(u.admin, 'run_automations', {})
    await refused(u.admin, 'advance_clock', { p_days: 30 })
  })

  it('refuses direct table writes', async () => {
    for (const sql of [
      `insert into employees (first_name, last_name, department, start_date) values ('a','b','IT', current_date)`,
      `update tasks set status = 'fait'`,
      `update offboardings set completed_at = now()`,
      `insert into equipment (type, label) values ('x','y')`,
      `update app_settings set mail_follow_days = 1`,
      `update profiles set role = 'admin'`,
      `update equipment_requests set status = 'recu'`,
    ]) {
      await expect(asUser(db, u.it, (tx) => tx.query(sql)), sql).rejects.toThrow(/permission denied/)
    }
  })
})

describe('onboarding workflow', () => {
  let caseId: string
  let employeeId: string

  it('is created by HR only, with 22 tasks and one request per item', async () => {
    await refused(u.it, 'create_onboarding', { p: await request('a@example.com') })
    await refused(u.manager, 'create_onboarding', { p: await request('a@example.com') })
    caseId = await call(u.hr, 'create_onboarding', { p: await request('lina.perrin@example.com') })
    employeeId = (await one<{ employee_id: string }>('select employee_id from onboardings where id = $1', [caseId])).employee_id
    expect(await one('select count(*)::int as n from tasks where onboarding_id = $1', [caseId])).toEqual({ n: 22 })
    expect(await one('select count(*)::int as n from equipment_requests where onboarding_id = $1', [caseId])).toEqual({ n: 2 })
    expect((await all('select 1 from notifications where recipient_id = $1', [u.it])).length).toBeGreaterThan(0)
    expect((await all('select 1 from notifications where recipient_id = $1', [u.manager2])).length).toBe(0)
  })

  it('validates on the server', async () => {
    await refused(u.hr, 'create_onboarding', { p: await request('LINA.PERRIN@example.com') }, /already exists/)
    await refused(u.hr, 'create_onboarding', { p: await request('x@example.com', { startDate: await day(-1) }) }, /cannot be in the past/)
    await refused(u.hr, 'create_onboarding', { p: await request('x@example.com', { department: 'Ingénierie' }) }, /department/)
  })

  it('hides the file from another manager', async () => {
    const seen = await asUser(db, u.manager2, async (tx) => (await tx.query('select id from tasks')).rows)
    expect(seen).toHaveLength(0)
    const task = await one<{ id: string }>(`select id from tasks where onboarding_id = $1 and assigned_role = 'manager' limit 1`, [caseId])
    await refused(u.manager2, 'set_task_status', { p_id: task.id, p_status: 'done' }, /not found/)
  })

  it('runs equipment case A (stock) and case B (purchase)', async () => {
    const reqs = await all<{ id: string; category: string }>('select id, category from equipment_requests where onboarding_id = $1', [caseId])
    const laptop = reqs.find((r) => r.category === 'Laptop')!
    const monitor = reqs.find((r) => r.category === 'Monitor')!
    await refused(u.hr, 'add_equipment', { p: { category: 'Laptop', name: 'ThinkPad', location: 'Lyon' } })
    const asset = await call(u.it, 'add_equipment', { p: { category: 'Laptop', name: 'ThinkPad T14', location: 'Lyon — IT store' } })
    await refused(u.manager, 'reserve_equipment', { p_request: laptop.id, p_equipment: asset })
    await call(u.it, 'reserve_equipment', { p_request: laptop.id, p_equipment: asset })
    await refused(u.it, 'reserve_equipment', { p_request: laptop.id, p_equipment: asset }, /not waiting/)
    await call(u.it, 'assign_equipment', { p_request: laptop.id })

    await call(u.it, 'mark_unavailable', { p_request: monitor.id })
    await call(u.it, 'create_purchase_request', { p_request: monitor.id, p_cost: 320, p_supplier: 'Dell', p_justification: 'No monitor in stock at all.' })
    await refused(u.it, 'decide_purchase', { p_request: monitor.id, p_approve: true })
    await refused(u.manager2, 'decide_purchase', { p_request: monitor.id, p_approve: true }, /not found/)
    await refused(u.manager, 'decide_purchase', { p_request: monitor.id, p_approve: false, p_note: '' }, /reason is required/)
    await call(u.manager, 'decide_purchase', { p_request: monitor.id, p_approve: true, p_note: 'ok' })
    await call(u.it, 'receive_purchase', { p_request: monitor.id, p_name: 'Dell U2724', p_location: 'Lyon — IT store' })
    const system = () => one<{ status: string }>(`select status from tasks where onboarding_id = $1 and system_kind = 'equipment'`, [caseId])
    expect((await system()).status).not.toBe('fait')
    await call(u.it, 'assign_equipment', { p_request: monitor.id })
    expect((await system()).status).toBe('fait')
  })

  it('completes when accounts are created and every task is done or approved', async () => {
    await refused(u.hr, 'create_accounts', { p_case: caseId })
    await call(u.it, 'create_accounts', { p_case: caseId })
    expect((await one<{ work_email: string }>('select work_email from employees where id = $1', [employeeId])).work_email).toBe('lina.perrin@demo.fr')

    const system = await one<{ id: string }>('select id from tasks where onboarding_id = $1 and system_kind is not null limit 1', [caseId])
    await refused(u.admin, 'set_task_status', { p_id: system.id, p_status: 'todo' }, /automatically/)

    const approval = await one<{ id: string }>('select id from tasks where onboarding_id = $1 and requires_approval', [caseId])
    await refused(u.hr, 'set_task_status', { p_id: approval.id, p_status: 'done' })
    await call(u.it, 'set_task_status', { p_id: approval.id, p_status: 'done' })
    await refused(u.it, 'decide_task', { p_id: approval.id, p_approve: true })
    await refused(u.manager, 'decide_task', { p_id: approval.id, p_approve: false, p_note: ' ' }, /reason/)
    await call(u.manager, 'decide_task', { p_id: approval.id, p_approve: true })
    await refused(u.it, 'reassign_task', { p_id: approval.id, p_assignee: u.hr }, /cannot take/)
    await call(u.it, 'add_task_comment', { p_id: approval.id, p_text: 'Done' })

    const open = await all<{ id: string; assigned_role: string }>(`select id, assigned_role from tasks where onboarding_id = $1 and status <> 'fait'`, [caseId])
    const actor: Record<string, string> = { rh: u.hr, it: u.it, manager: u.manager }
    for (const t of open) await call(actor[t.assigned_role], 'set_task_status', { p_id: t.id, p_status: 'done' })
    expect((await one<{ done: boolean }>('select completed_at is not null as done from onboardings where id = $1', [caseId])).done).toBe(true)
  })
})

describe('offboarding workflow', () => {
  let caseId: string
  let employeeId: string

  it('is declared by HR only', async () => {
    employeeId = (await one<{ id: string }>(`insert into employees (first_name, last_name, department, start_date, manager_id)
      values ('Omar', 'Leaving', 'Sales', app_today() - 400, $1) returning id`, [u.manager])).id
    await db.query(`insert into equipment (type, label, category, status, employee_id) values ('Laptop','Old laptop','Laptop','attribue',$1)`, [employeeId])
    const p = { employeeId, departureDate: await day(5), reason: 'Resignation', hrId: u.hr, itId: u.it, managerId: u.manager, notes: '' }
    await refused(u.manager, 'create_departure', { p })
    await refused(u.it, 'create_departure', { p })
    caseId = await call(u.hr, 'create_departure', { p })
    await refused(u.hr, 'create_departure', { p }, /already exists/)
    expect(await one('select count(*)::int as n from offboarding_access_items where offboarding_id = $1', [caseId])).toEqual({ n: 6 })
  })

  it('goes through access review, mail follow-up and reminders', async () => {
    const items = await all<{ id: string }>('select id from offboarding_access_items where offboarding_id = $1', [caseId])
    await refused(u.hr, 'set_access_decision', { p_case: caseId, p_item: items[0].id, p_decision: 'revoke' })
    await refused(u.it, 'complete_access_review', { p_case: caseId }, /incomplete/)
    for (const i of items) await call(u.it, 'set_access_decision', { p_case: caseId, p_item: i.id, p_decision: 'revoke' })
    await call(u.it, 'complete_access_review', { p_case: caseId })
    await refused(u.hr, 'save_email_followup', { p_case: caseId, p_forwarding: u.manager, p_auto_reply: true })
    await refused(u.it, 'close_account', { p_case: caseId }, /after the reminders/)
    await call(u.manager, 'save_email_followup', { p_case: caseId, p_forwarding: u.manager, p_auto_reply: true })
    await call(u.it, 'send_reminders_now', { p_case: caseId })
  })

  it('closes only when every condition holds', async () => {
    await refused(u.it, 'close_account', { p_case: caseId }, /has not ended/)
    // Moving the server clock is only possible with database owner rights.
    await db.exec('update app_settings set demo_offset_days = 60')
    await db.exec('select run_automations()')
    expect((await one<{ done: boolean }>('select completed_at is not null as done from offboardings where id = $1', [caseId])).done).toBe(false)
    await refused(u.it, 'close_account', { p_case: caseId }, /Manager approval/)
    await refused(u.it, 'approve_closure', { p_case: caseId })
    await call(u.manager, 'approve_closure', { p_case: caseId })
    await refused(u.it, 'close_account', { p_case: caseId }, /Equipment return/)
    await call(u.it, 'confirm_equipment_returned', { p_case: caseId })
    expect(await one(`select count(*)::int as n from equipment where employee_id = $1`, [employeeId])).toEqual({ n: 0 })
    await refused(u.hr, 'close_account', { p_case: caseId })
    await call(u.it, 'close_account', { p_case: caseId })
    expect(await one(`select step, status from offboardings where id = $1`, [caseId])).toEqual({ step: 5, status: 'ferme' })
    expect(await one(`select count(*)::int as n from tasks where offboarding_id = $1 and status <> 'fait'`, [caseId])).toEqual({ n: 0 })
  })

  it('raises one overdue notification per task and recipient', async () => {
    await db.exec('select run_automations()')
    await db.exec('select run_automations()')
    const dup = await all(`select recipient_id, data->>'key' from notifications where data->>'key' like 'ovd_%' group by 1, 2 having count(*) > 1`)
    expect(dup).toHaveLength(0)
  })
})

describe('settings and roles', () => {
  it('lets only an administrator change policy and roles', async () => {
    await refused(u.hr, 'update_policy', { p_retention: 40, p_lead: 7, p_require_manager: true })
    await refused(u.admin, 'update_policy', { p_retention: 5, p_lead: 7, p_require_manager: true }, /before the end/)
    await call(u.admin, 'update_policy', { p_retention: 40, p_lead: 7, p_require_manager: false })
    await refused(u.hr, 'set_user_role', { p_user: u.hr, p_role: 'admin' })
    await refused(u.admin, 'set_user_role', { p_user: u.admin, p_role: 'hr' }, /Unknown role/)
    await refused(u.admin, 'set_user_role', { p_user: u.admin, p_role: 'rh' }, /last administrator/)
  })

  it('gives managers inventory totals but not assets', async () => {
    const assets = await asUser(db, u.manager2, async (tx) => (await tx.query('select id from equipment')).rows)
    expect(assets).toHaveLength(0)
    const totals = await rpc(db, u.manager2, 'equipment_availability')
    expect(totals.rows.length).toBeGreaterThan(0)
  })

  it('lets users change only their own notifications', async () => {
    const r = await asUser(db, u.hr, (tx) => tx.query('update notifications set read_at = now() where recipient_id = $1', [u.it]))
    expect(r.affectedRows).toBe(0)
  })
})
