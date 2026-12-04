// Fictional people and files for the LOCAL TEST BACKEND only. Every change goes through the same
// server functions the app uses, except the few employees who were "already working here", which
// are inserted directly because the app only creates future hires.
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createUser, rpc } from './db.mjs'
import { hashPassword } from './server.mjs'

const STAFF = [
  ['hr', 'Claire Dubois', 'rh'],
  ['it', 'Julien Morel', 'it'],
  ['manager', 'Sophie Laurent', 'manager'],
  ['manager2', 'Thomas Girard', 'manager'],
  ['admin', 'Nadia Benali', 'admin'],
]

export async function seed(db, root) {
  const { rows } = await db.query('select count(*)::int as n from auth.users')
  if (rows[0].n > 0) return false

  // Test accounts with random passwords, written only to the git-ignored .local-db folder.
  const u = {}
  const lines = ['LOCAL TEST ACCOUNTS — local test backend only, never use these anywhere else.', '']
  for (const [key, name, role] of STAFF) {
    const email = `${key}@test.local`
    const password = randomBytes(9).toString('base64url')
    u[key] = await createUser(db, { email, name, role, passwordHash: hashPassword(password) })
    lines.push(`${role.padEnd(8)} ${email.padEnd(22)} ${password}`)
  }
  writeFileSync(join(root, 'test-accounts.txt'), lines.join('\n') + '\n')

  const step = async (label, fn) => {
    try {
      return await fn()
    } catch (e) {
      console.warn(`seed: ${label} skipped — ${e.message}`)
    }
  }
  const call = async (who, name, args) => {
    const res = await rpc(db, u[who], name, args)
    return res.rows[0]?.[name]
  }
  const day = async (offset) => (await db.query('select (app_today() + $1::int)::text as d', [offset])).rows[0].d
  const domain = (await db.query('select company_domain from app_settings where id = 1')).rows[0].company_domain

  // People already working here.
  const existing = {}
  for (const [key, first, last, dept, title, ago, mgr] of [
    ['emilie', 'Émilie', 'Roux', 'Sales', 'Account Manager', 400, 'manager'],
    ['hugo', 'Hugo', 'Lefèvre', 'Engineering', 'Software Engineer', 900, 'manager2'],
    ['ines', 'Inès', 'Moreau', 'Finance', 'Financial Analyst', 600, 'manager'],
    ['lucas', 'Lucas', 'Bernard', 'Operations', 'Logistics Coordinator', 300, 'manager2'],
    ['camille', 'Camille', 'Petit', 'Marketing', 'Marketing Specialist', 500, 'manager'],
  ]) {
    const email = `${first.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}.${last.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}@${domain}`
    existing[key] = (
      await db.query(
        `insert into employees (first_name, last_name, department, job_title, start_date, manager_id, work_email, location, employment_type, phone)
         values ($1, $2, $3, $4, app_today() - $5::int, $6, $7, 'Lyon, France', 'Permanent (CDI)', '+33 4 72 00 00 00') returning id`,
        [first, last, dept, title, ago, u[mgr], email],
      )
    ).rows[0].id
  }

  // Inventory, added by IT.
  const items = {}
  for (const [key, name, category, condition] of [
    ['lap1', 'Dell Latitude 7450 · 16 GB', 'Laptop', 'New'],
    ['lap2', 'Dell Latitude 7450 · 16 GB', 'Laptop', 'Excellent'],
    ['lap3', 'Lenovo ThinkPad T14 · 32 GB', 'Laptop', 'Good'],
    ['mon1', 'Dell P2723QE 27"', 'Monitor', 'New'],
    ['mon2', 'Dell P2723QE 27"', 'Monitor', 'Good'],
    ['head1', 'Jabra Evolve2 65', 'Headset', 'New'],
    ['dock1', 'Dell WD22TB4 dock', 'Docking station', 'Good'],
  ]) {
    items[key] = await step(`equipment ${key}`, () => call('it', 'add_equipment', { p: { name, category, condition, location: 'Lyon — IT store' } }))
  }
  // Two assets already in use.
  await db.query(`update equipment set status = 'attribue', employee_id = $1 where id = $2`, [existing.lucas, items.lap3])
  await db.query(`update equipment set status = 'attribue', employee_id = $1 where id = $2`, [existing.hugo, items.mon2])

  // New hires, created by HR.
  const hire = async (key, first, last, dept, title, offset, mgr, laptopProfile, equipment) =>
    step(`onboarding ${key}`, async () =>
      call('hr', 'create_onboarding', {
        p: {
          firstName: first, lastName: last, email: `${key}.personal@example.com`, phone: '+33 6 10 20 30 40', title, department: dept,
          employmentType: 'Permanent (CDI)', startDate: await day(offset), managerId: u[mgr], location: 'Lyon, France', photoPath: '',
          it: { laptop: true, laptopProfile, emailAccount: true, software: ['Microsoft 365', 'Microsoft Teams'], equipment, permissions: [], notes: '' },
        },
      }),
    )
  const lea = await hire('lea', 'Léa', 'Fontaine', 'Engineering', 'Frontend Developer', 21, 'manager', 'Developer', ['Monitor', 'Headset'])
  const karim = await hire('karim', 'Karim', 'Haddad', 'Sales', 'Sales Representative', 9, 'manager2', 'Standard', ['Phone', 'Headset'])
  await hire('zoe', 'Zoé', 'Mercier', 'Finance', 'Accountant', 35, 'manager', 'Standard', ['Monitor'])

  // Léa: HR has done the first tasks and IT reserved then assigned her laptop (case A).
  if (lea) {
    const tasks = (await db.query(`select id from tasks where onboarding_id = $1 and assigned_role = 'rh' and coalesce(system_kind, '') = '' order by stage, due_date limit 3`, [lea])).rows
    for (const t of tasks) await step('task done', () => call('hr', 'set_task_status', { p_id: t.id, p_status: 'done' }))
    const req = (await db.query(`select id from equipment_requests where onboarding_id = $1 and category = 'Laptop'`, [lea])).rows[0]
    if (req) {
      await step('reserve laptop', () => call('it', 'reserve_equipment', { p_request: req.id, p_equipment: items.lap1 }))
      await step('assign laptop', () => call('it', 'assign_equipment', { p_request: req.id }))
    }
  }
  // Karim: no phone in stock, purchase waiting for his manager (case B).
  if (karim) {
    const req = (await db.query(`select id from equipment_requests where onboarding_id = $1 and category = 'Phone'`, [karim])).rows[0]
    if (req) {
      await step('phone unavailable', () => call('it', 'mark_unavailable', { p_request: req.id }))
      await step('phone purchase', () => call('it', 'create_purchase_request', { p_request: req.id, p_cost: 420, p_supplier: 'Bouygues Telecom Entreprises', p_justification: 'No phone available in stock for the new sales representative.' }))
    }
  }
  // Lucas is leaving.
  await step('departure', async () =>
    call('hr', 'declare_departure', { p: { employeeId: existing.lucas, departureDate: await day(5), reason: 'Resignation', hrId: u.hr, itId: u.it, managerId: u.manager2, notes: 'Handover to Hugo Lefèvre.' } }),
  )
  return true
}
