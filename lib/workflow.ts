import type { AppState, Employee, OffboardingCase, OnboardingCase, Priority, Role, Task, Team } from './types'
import { tr } from './i18n/t'
import { addDays, daysFromToday, fmtDate, pct, todayISO } from './utils'

// ---------------------------------------------------------------------------
// Onboarding journey — six stages, each with task templates.
// offset = days relative to the employee's start date.
// ---------------------------------------------------------------------------

interface TaskTemplate {
  title: string
  description: string
  team: Team
  offset: number
  priority: Priority
  system?: Task['system']
  requiresApproval?: boolean
}

export interface StageDef {
  number: string
  title: string
  window: string
  summary: string
  tasks: TaskTemplate[]
}

export const ONBOARDING_STAGES: StageDef[] = [
  {
    number: '01',
    title: 'Pre-Onboarding',
    window: 'Before day one',
    summary: 'Collect information, prepare paperwork and get equipment ready.',
    tasks: [
      { title: 'Collect employee information', description: 'Gather identity, bank and emergency contact details through the HR portal.', team: 'HR', offset: -21, priority: 'high' },
      { title: 'Prepare paperwork and employment contract', description: 'Draft the contract and administrative documents for signature.', team: 'HR', offset: -18, priority: 'high' },
      { title: 'Prepare new-hire training plan', description: 'Define the first-month training path and nominate an onboarding buddy.', team: 'Manager', offset: -10, priority: 'medium' },
      { title: 'Order IT equipment', description: 'Completed automatically once every equipment request is assigned.', team: 'IT', offset: -14, priority: 'high', system: 'equipment' },
    ],
  },
  {
    number: '02',
    title: 'Employment Starts',
    window: 'Day 1 – 3',
    summary: 'Contract validation, accounts and a warm welcome.',
    tasks: [
      { title: 'Create employee accounts', description: 'Create the directory identity and mailbox. Completed from the onboarding file once IT confirms creation.', team: 'IT', offset: -2, priority: 'urgent', system: 'account' },
      { title: 'Validate signed employment contract', description: 'Check the signed contract and file it in the employee record.', team: 'HR', offset: 0, priority: 'high' },
      { title: 'Assign access rights', description: 'Grant application and building access. Requires manager approval.', team: 'IT', offset: 0, priority: 'high', requiresApproval: true },
      { title: 'Code of Conduct acknowledgement', description: 'Employee reads and acknowledges the FläktGroup Code of Conduct.', team: 'HR', offset: 1, priority: 'medium' },
      { title: 'Introduce employee to the team', description: 'Team welcome meeting and introduction to key contacts.', team: 'Manager', offset: 1, priority: 'medium' },
    ],
  },
  {
    number: '03',
    title: 'First Weeks',
    window: 'Week 1 – 3',
    summary: 'Work environment, tools and clear expectations.',
    tasks: [
      { title: 'Work environment and safety induction', description: 'Site tour, health & safety rules and workstation setup.', team: 'Manager', offset: 5, priority: 'medium' },
      { title: 'Tools and software walkthrough', description: 'Hands-on session for the core tools and business applications.', team: 'IT', offset: 7, priority: 'medium' },
      { title: 'Define job expectations', description: 'Agree on objectives, responsibilities and ways of working.', team: 'Manager', offset: 10, priority: 'high' },
      { title: 'Schedule initial training', description: 'Book the mandatory induction and product training sessions.', team: 'HR', offset: 14, priority: 'medium' },
    ],
  },
  {
    number: '04',
    title: 'First Months',
    window: 'Month 1 – 3',
    summary: 'Integration, skills and first performance follow-up.',
    tasks: [
      { title: 'Team integration check-in', description: 'One-to-one check-in on integration and well-being.', team: 'Manager', offset: 30, priority: 'medium' },
      { title: 'Skills training plan', description: 'Plan role-specific skills training for the next quarter.', team: 'HR', offset: 60, priority: 'low' },
      { title: 'Performance follow-up', description: 'First structured performance conversation.', team: 'Manager', offset: 90, priority: 'medium' },
    ],
  },
  {
    number: '05',
    title: 'First 6 Months',
    window: 'Month 4 – 6',
    summary: 'Induction review and evaluation of progress.',
    tasks: [
      { title: 'Induction review', description: 'Review the induction programme with the employee.', team: 'HR', offset: 150, priority: 'medium' },
      { title: 'Identify additional training needs', description: 'Capture further training needs and budget them.', team: 'Manager', offset: 165, priority: 'low' },
      { title: 'Progress evaluation', description: 'End of probation / six-month evaluation.', team: 'Manager', offset: 180, priority: 'high' },
    ],
  },
  {
    number: '06',
    title: 'First Year',
    window: 'Month 7 – 12',
    summary: 'Training completed, skills obtained, relationships built.',
    tasks: [
      { title: 'Confirm initial training completed', description: 'Verify the induction curriculum is fully completed.', team: 'HR', offset: 330, priority: 'medium' },
      { title: 'Validate essential skills', description: 'Confirm the essential skills for the role are obtained.', team: 'Manager', offset: 350, priority: 'medium' },
      { title: 'Relationship building review', description: 'Annual review of network, mentoring and collaboration.', team: 'Manager', offset: 365, priority: 'low' },
    ],
  },
]

export interface CaseProgress {
  done: number
  total: number
  pct: number
  stages: { done: number; total: number; pct: number }[]
  currentStage: number
}

export function onboardingProgress(state: AppState, caseId: string): CaseProgress {
  const tasks = state.tasks.filter((t) => t.caseId === caseId)
  const stages = ONBOARDING_STAGES.map((_, i) => {
    const st = tasks.filter((t) => t.stage === i)
    const done = st.filter((t) => t.status === 'done').length
    return { done, total: st.length, pct: pct(done, st.length) }
  })
  const done = tasks.filter((t) => t.status === 'done').length
  let currentStage = stages.findIndex((s) => s.pct < 100)
  if (currentStage === -1) currentStage = stages.length - 1
  return { done, total: tasks.length, pct: pct(done, tasks.length), stages, currentStage }
}

export type OnboardingStatus = 'in_progress' | 'waiting' | 'paused' | 'completed' | 'not_started'

export function onboardingStatus(state: AppState, c: OnboardingCase): { status: OnboardingStatus; reason?: string } {
  if (c.completedAt) return { status: 'completed' }
  if (c.pausedAt) return { status: 'paused', reason: c.pauseReason }
  if (c.accountRequest?.status === 'pending') return { status: 'waiting', reason: tr('Account request awaiting approval') }
  const reqs = state.equipmentRequests.filter((r) => r.caseId === c.id)
  const blocked = reqs.find((r) => r.status === 'waiting_approval')
  if (blocked) return { status: 'waiting', reason: tr('{category} purchase awaiting approval', { category: blocked.category }) }
  const ordered = reqs.find((r) => r.status === 'purchase_approved' || r.status === 'unavailable')
  if (ordered) return { status: 'waiting', reason: tr(ordered.status === 'unavailable' ? '{category} unavailable' : '{category} on order', { category: ordered.category }) }
  const pendingApproval = state.tasks.find((t) => t.caseId === c.id && t.status === 'pending_approval')
  if (pendingApproval) return { status: 'waiting', reason: tr('Approval: {title_lc}', { title_lc: pendingApproval.title }) }
  const prog = onboardingProgress(state, c.id)
  if (prog.done === 0) return { status: 'not_started' }
  return { status: 'in_progress' }
}

// ---------------------------------------------------------------------------
// Offboarding workflow
// ---------------------------------------------------------------------------

export const OFFBOARDING_STEPS = [
  { number: '01', title: 'Departure Declared', owner: 'HR', summary: 'HR records the departure and the responsible people.' },
  { number: '02', title: 'Access Review', owner: 'IT', summary: 'Review accounts and permissions: revoke or keep for follow-up.' },
  { number: '03', title: 'Email Follow-up', owner: 'IT · Manager', summary: 'Mailbox stays open for the follow-up period defined by policy.' },
  { number: '04', title: 'Automated Reminders', owner: 'System', summary: 'IT and the manager are reminded before the planned closure.' },
  { number: '05', title: 'Account Closure', owner: 'IT', summary: 'IT confirms closure after the follow-up period and approvals.' },
  { number: '06', title: 'Process Completed', owner: 'HR', summary: 'All actions recorded with their final status.' },
] as const

export type OffboardingStatus = 'scheduled' | 'in_progress' | 'awaiting_closure' | 'completed'

export function offboardingStatus(c: OffboardingCase): OffboardingStatus {
  if (c.completedAt) return 'completed'
  if (c.step >= 3) return 'awaiting_closure'
  if (daysFromToday(c.departureDate) > 0 && c.step <= 1) return 'scheduled'
  return 'in_progress'
}

export function offboardingProgress(c: OffboardingCase) {
  if (c.completedAt) return 100
  return Math.round((c.step / (OFFBOARDING_STEPS.length - 1)) * 100)
}

export function closureBlockers(c: OffboardingCase, requireManager: boolean): string[] {
  const b: string[] = []
  if (daysFromToday(c.closureDate) > 0) b.push(tr('Follow-up period runs until {date}', { date: fmtDate(c.closureDate) }))
  if (requireManager && !c.managerApprovedAt) b.push(tr('Manager approval required'))
  if (!c.equipmentReturned) b.push(tr('Equipment return not confirmed'))
  if (c.access.some((a) => a.decision === 'pending')) b.push(tr('Access review incomplete'))
  return b
}

export function reminderDate(c: OffboardingCase, leadDays: number) {
  return addDays(c.closureDate, -leadDays)
}

// ---------------------------------------------------------------------------
// Role-based access control
// ---------------------------------------------------------------------------

export type Permission =
  | 'employee.create'
  | 'employee.edit'
  | 'onboarding.create'
  | 'onboarding.pause'
  | 'account.approve'
  | 'retention.manage'
  | 'data.anonymize'
  | 'offboarding.create'
  | 'equipment.manage'
  | 'account.manage'
  | 'closure.confirm'
  | 'approve'
  | 'settings.workflow'
  | 'users.manage'
  | 'audit.view'
  | 'reports.view'

const MATRIX: Record<Role, Permission[]> = {
  hr: ['employee.create', 'employee.edit', 'onboarding.create', 'onboarding.pause', 'offboarding.create', 'retention.manage', 'reports.view', 'audit.view'],
  it: ['equipment.manage', 'account.manage', 'closure.confirm', 'reports.view'],
  manager: ['approve', 'reports.view'],
  // The System Administrator can do everything the other roles can, except create employee requests and departures (HR only).
  admin: ['employee.edit', 'onboarding.pause', 'account.approve', 'retention.manage', 'data.anonymize', 'equipment.manage', 'account.manage', 'closure.confirm', 'approve', 'settings.workflow', 'users.manage', 'audit.view', 'reports.view'],
}

export function can(role: Role, p: Permission) {
  return MATRIX[role].includes(p)
}

/** Mirrors create_departure: a current arrival cannot be declared leaving before its start date. */
export function notStartedYet(e: Employee, today = todayISO()) {
  return !!e.arrivalOpen && e.startDate > today
}

export const ROLE_LABEL: Record<Role, string> = {
  hr: 'HR · Human Resources',
  it: 'IT Administrator',
  manager: 'Manager',
  admin: 'System Administrator',
}

export const ROLE_SHORT: Record<Role, string> = { hr: 'HR', it: 'IT', manager: 'Manager', admin: 'Admin' }

export function teamForRole(role: Role): Team | null {
  return role === 'hr' ? 'HR' : role === 'it' ? 'IT' : role === 'manager' ? 'Manager' : null
}

export function isOverdue(t: Task) {
  return t.status !== 'done' && t.status !== 'rejected' && t.dueDate < todayISO()
}
