// Database rows → the shapes the screens use. Pure functions, no I/O.

import type {
  Activity,
  AppNotification,
  AppState,
  Department,
  Employee,
  Equipment,
  EquipmentCategory,
  EquipmentRequest,
  EquipmentRequestStatus,
  EquipmentStatus,
  ITRequirements,
  NotificationCategory,
  OffboardingCase,
  OnboardingCase,
  Role,
  Settings,
  Task,
  TaskStatus,
  Team,
} from '../types'
import type { Database, Row } from './database'

export const toRole = (r: string | null | undefined): Role | null => (r === 'rh' ? 'hr' : r === 'it' || r === 'manager' || r === 'admin' ? r : null)
export const fromRole = (r: Role | null) => (r === 'hr' ? 'rh' : r)

const LEGACY_DEPARTMENTS: Record<string, Department> = { Tech: 'Engineering', Ventes: 'Sales' }
const department = (d: string) => (LEGACY_DEPARTMENTS[d] ?? d) as Department

const CATEGORIES: [RegExp, EquipmentCategory][] = [
  [/portable|laptop|macbook|latitude/i, 'Laptop'],
  [/[ée]cran|monitor/i, 'Monitor'],
  [/clavier|keyboard/i, 'Keyboard'],
  [/casque|headset/i, 'Headset'],
  [/dock|station/i, 'Docking station'],
  [/phone/i, 'Phone'],
  [/badge/i, 'Badge'],
]
export const categoryOf = (category: string | null, hint: string): EquipmentCategory =>
  (category as EquipmentCategory | null) ?? CATEGORIES.find(([re]) => re.test(hint))?.[1] ?? 'Laptop'

const EQUIPMENT_STATUS: Record<string, EquipmentStatus> = {
  en_stock: 'available',
  attribue: 'assigned',
  hors_service: 'unavailable',
  en_commande: 'unavailable',
  reserved: 'reserved',
  maintenance: 'maintenance',
}
export const equipmentStatus = (s: string) => EQUIPMENT_STATUS[s] ?? 'unavailable'

const TASK_STATUS: Record<string, TaskStatus> = { a_faire: 'todo', en_cours: 'in_progress', fait: 'done', pending_approval: 'pending_approval', rejected: 'rejected' }

const hueOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '')

const STAFF_TITLE: Record<Role, string> = { hr: 'Human Resources', it: 'IT Administrator', manager: 'Manager', admin: 'System Administrator' }
const STAFF_DEPARTMENT: Record<Role, Department> = { hr: 'Human Resources', it: 'IT', manager: 'Operations', admin: 'IT' }

function staffMember(p: Row<'profiles'>, role: Role): Employee {
  const [first, ...rest] = (p.full_name || p.email).trim().split(/\s+/)
  return {
    id: p.id,
    firstName: first,
    lastName: rest.join(' '),
    email: p.email,
    phone: '',
    title: STAFF_TITLE[role],
    department: STAFF_DEPARTMENT[role],
    location: '',
    startDate: day(p.created_at),
    employmentType: 'Permanent (CDI)',
    status: 'active',
    hue: hueOf(p.id),
    staff: role,
  }
}

const NO_IT: ITRequirements = { laptop: false, laptopProfile: 'Standard', emailAccount: false, software: [], equipment: [], permissions: [], notes: '' }

const NOTIFICATION_CATEGORIES: NotificationCategory[] = ['onboarding', 'equipment', 'approval', 'account', 'offboarding', 'task']
const LEGACY_CATEGORY: Record<string, NotificationCategory> = { investissement: 'equipment', reprise: 'equipment', recap: 'approval', action: 'task', rappel: 'offboarding' }
const modernLink = (link: string | null) => link?.replace(/^\/onboardings\//, '/onboarding/').replace(/^\/offboardings\//, '/offboarding/') ?? undefined

const LEGACY_ACTIONS: Record<string, [string, Activity['kind']]> = {
  employee_created: ['created the record of', 'employee'],
  equipment_requested: ['requested equipment for', 'equipment'],
  equipment_recu: ['received equipment for', 'equipment'],
  equipment_annulee: ['cancelled an equipment request for', 'equipment'],
  task_done: ['completed task', 'task'],
  task_reopened: ['reopened task', 'task'],
  onboarding_transition: ['updated the onboarding of', 'onboarding'],
  offboarding_declared: ['declared departure of', 'offboarding'],
  offboarding_transition: ['updated the offboarding of', 'offboarding'],
  offboarding_auto: ['updated the offboarding of', 'offboarding'],
}

export interface MapContext {
  userId: string
  role: Role
  device: Pick<Settings, 'theme' | 'sidebarCollapsed'>
  photos: Map<string, string>
}

export function toState(db: Database, ctx: MapContext): AppState {
  const by = <T,>(rows: T[], key: (r: T) => string | null) => {
    const m = new Map<string, T[]>()
    for (const r of rows) {
      const k = key(r)
      if (!k) continue
      const list = m.get(k)
      if (list) list.push(r)
      else m.set(k, [r])
    }
    return m
  }
  const comments = by(db.task_comments, (c) => c.task_id)
  const taskEvents = by(db.task_events, (e) => e.task_id)
  const requestEvents = by(db.equipment_request_events, (e) => e.request_id)
  const access = by(db.offboarding_access_items, (a) => a.offboarding_id)
  const purchases = new Map(db.purchase_requests.map((p) => [p.request_id, p]))
  const rowsById = new Map(db.employees.map((e) => [e.id, e]))
  const onboardingOf = new Map(db.onboardings.map((o) => [o.employee_id, o]))
  const offboardingOf = new Map(db.offboardings.map((o) => [o.employee_id, o]))
  const offClosed = (o: Row<'offboardings'>) => (o.flow_version ? !!o.completed_at : o.status === 'ferme' || o.status === 'archive')
  const onbClosed = (o: Row<'onboardings'>) => (o.flow_version ? !!o.completed_at : o.status === 'termine')

  const employees: Employee[] = db.employees.map((e) => {
    const off = offboardingOf.get(e.id)
    const onb = onboardingOf.get(e.id)
    return {
      id: e.id,
      firstName: e.first_name,
      lastName: e.last_name,
      email: e.work_email ?? e.personal_email ?? '',
      phone: e.phone ?? '',
      title: e.job_title ?? '',
      department: department(e.department),
      location: e.location ?? '',
      managerId: e.manager_id ?? undefined,
      startDate: e.start_date,
      employmentType: (e.employment_type ?? 'Permanent (CDI)') as Employee['employmentType'],
      status: off ? (offClosed(off) ? 'departed' : 'offboarding') : onb && !onbClosed(onb) ? 'onboarding' : 'active',
      photo: e.photo_path ? ctx.photos.get(e.photo_path) : undefined,
      hue: hueOf(e.id),
      invitedAt: e.invited_at ?? undefined,
      arrivalOpen: onb?.flow_version === 2 && !onb.completed_at,
    }
  })
  const logins = new Set(db.employees.map((e) => e.user_id))
  const accounts = db.profiles.map((p) => ({ id: p.id, email: p.email, name: p.full_name || p.email, role: toRole(p.role), newEmployee: logins.has(p.id) }))
  const staff = db.profiles.flatMap((p) => {
    const role = toRole(p.role)
    return role ? [staffMember(p, role)] : []
  })

  const accountRequests = by([...db.account_requests].sort((a, b) => a.requested_at.localeCompare(b.requested_at)), (r) => r.onboarding_id)

  const onboarding: OnboardingCase[] = db.onboardings.map((o) => {
    const done = onbClosed(o)
    const r = accountRequests.get(o.id)?.at(-1)
    return {
      id: o.id,
      employeeId: o.employee_id,
      hrId: o.hr_id ?? '',
      itId: o.it_id ?? '',
      managerId: rowsById.get(o.employee_id)?.manager_id ?? '',
      createdAt: o.created_at,
      it: { ...NO_IT, ...(o.it_requirements ?? {}) },
      accountStatus: (o.account_status ?? (done ? 'created' : 'not_requested')) as OnboardingCase['accountStatus'],
      accountRequest: r
        ? {
            id: r.id,
            status: r.status as 'pending' | 'approved' | 'refused',
            requestedBy: r.requested_by ?? '',
            requestedAt: r.requested_at,
            decidedBy: r.decided_by ?? undefined,
            decidedAt: r.decided_at ?? undefined,
            note: r.note ?? undefined,
          }
        : undefined,
      pausedAt: o.paused_at ?? undefined,
      pauseReason: o.pause_reason ?? undefined,
      completedAt: done ? (o.completed_at ?? o.updated_at) : undefined,
    }
  })

  const offboarding: OffboardingCase[] = db.offboardings.map((o) => {
    const closed = offClosed(o)
    const legacyStep = closed ? 5 : o.status === 'fermeture_en_attente' ? 4 : o.status === 'suivi_mail' ? 3 : 1
    const closure = o.mail_closure_date ?? o.departure_date
    return {
      id: o.id,
      employeeId: o.employee_id,
      departureDate: o.departure_date,
      reason: (o.reason ?? '') as OffboardingCase['reason'],
      hrId: o.hr_id ?? '',
      itId: o.it_id ?? '',
      managerId: o.manager_id ?? rowsById.get(o.employee_id)?.manager_id ?? '',
      createdAt: o.created_at,
      step: o.step ?? legacyStep,
      access: (access.get(o.id) ?? [])
        .sort((a, b) => a.position - b.position)
        .map((a) => ({ id: a.id, system: a.system, detail: a.detail, decision: a.decision as OffboardingCase['access'][number]['decision'] })),
      forwardingTo: o.forwarding_to ?? undefined,
      autoReply: o.auto_reply ?? false,
      retentionDays: o.retention_days ?? Math.round((Date.parse(closure) - Date.parse(o.departure_date)) / 86400000),
      closureDate: closure,
      remindersSentAt: o.reminders_sent_at ?? undefined,
      managerApprovedAt: o.manager_approved_at ?? undefined,
      accountClosedAt: o.account_closed_at ?? undefined,
      equipmentReturned: o.equipment_returned ?? closed,
      completedAt: closed ? (o.completed_at ?? o.updated_at) : undefined,
      notes: o.notes ?? '',
      retentionClass: o.retention_class === 'long' ? 'long' : 'standard',
      retentionReason: o.retention_reason ?? undefined,
      retentionUntil: o.retention_until ?? undefined,
      anonymizedAt: o.anonymized_at ?? undefined,
    }
  })

  const tasks: Task[] = db.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description ?? '',
    caseId: t.onboarding_id ?? t.offboarding_id ?? undefined,
    caseType: t.onboarding_id ? 'onboarding' : t.offboarding_id ? 'offboarding' : undefined,
    stage: t.stage ?? undefined,
    employeeId: t.employee_id,
    team: ({ rh: 'HR', it: 'IT', manager: 'Manager', admin: 'IT' } as Record<string, Team>)[t.assigned_role],
    assigneeId: t.assignee_id ?? '',
    dueDate: t.due_date ?? day(t.created_at),
    priority: (t.priority ?? 'medium') as Task['priority'],
    status: TASK_STATUS[t.status] ?? 'todo',
    requiresApproval: t.requires_approval,
    approverId: t.approver_id ?? undefined,
    submittedBy: t.submitted_by ?? undefined,
    system: (t.system_kind ?? undefined) as Task['system'],
    comments: (comments.get(t.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((c) => ({ id: c.id, authorId: c.author_id ?? '', at: c.created_at, text: c.body })),
    history: (taskEvents.get(t.id) ?? []).sort((a, b) => a.id - b.id).map((e) => ({ at: e.created_at, actorId: e.actor_id ?? 'system', text: e.message, vars: e.vars })),
    createdAt: t.created_at,
  }))

  const equipment: Equipment[] = db.equipment.map((e) => ({
    id: e.id,
    assetId: e.asset_tag ?? e.serial_number ?? e.id.slice(0, 8).toUpperCase(),
    name: e.label,
    category: categoryOf(e.category, `${e.type} ${e.label}`),
    status: equipmentStatus(e.status),
    assignedTo: e.employee_id ?? undefined,
    reservedFor: e.reserved_for ?? undefined,
    condition: (e.condition ?? 'Good') as Equipment['condition'],
    location: e.location ?? '',
    purchasedAt: e.purchased_at ?? day(e.created_at),
  }))

  const LEGACY_REQUEST: Record<string, EquipmentRequestStatus> = { en_attente: 'waiting_approval', recu: 'assigned', annulee: 'purchase_rejected' }
  const equipmentRequests: EquipmentRequest[] = db.equipment_requests.map((r) => {
    const p = purchases.get(r.id)
    return {
      id: r.id,
      caseId: r.onboarding_id,
      employeeId: r.employee_id,
      category: categoryOf(r.category, r.item),
      spec: r.item,
      status: (r.flow_status ?? LEGACY_REQUEST[r.status]) as EquipmentRequestStatus,
      equipmentId: r.equipment_id ?? undefined,
      purchase: p
        ? {
            id: p.id,
            reference: p.reference,
            estimatedCost: Number(p.estimated_cost),
            supplier: p.supplier,
            justification: p.justification,
            approverId: p.approver_id ?? '',
            status: p.status as 'pending' | 'approved' | 'rejected',
            createdAt: p.created_at,
            decidedAt: p.decided_at ?? undefined,
            decisionNote: p.decision_note ?? undefined,
            expectedDelivery: p.expected_delivery ?? undefined,
          }
        : undefined,
      neededBy: r.needed_by ?? rowsById.get(r.employee_id)?.start_date ?? day(r.created_at),
      history: (requestEvents.get(r.id) ?? []).sort((a, b) => a.id - b.id).map((e) => ({ at: e.created_at, actorId: e.actor_id ?? 'system', text: e.message, vars: e.vars })),
      createdAt: r.created_at,
    }
  })

  const notifications: AppNotification[] = db.notifications.map((n) => ({
    id: n.id,
    category: NOTIFICATION_CATEGORIES.includes(n.type as NotificationCategory) ? (n.type as NotificationCategory) : (LEGACY_CATEGORY[n.type] ?? 'task'),
    title: n.data?.title ?? n.title,
    body: n.data?.body ?? n.body ?? '',
    vars: n.data?.vars,
    at: n.created_at,
    readBy: n.read_at ? [ctx.userId] : [],
    roles: [ctx.role],
    link: modernLink(n.link),
    tone: (n.tone ?? 'info') as AppNotification['tone'],
  }))

  const activity: Activity[] = db.activity_logs.map((a) => {
    const base = { id: String(a.id), at: a.created_at, actorId: a.actor_id ?? 'system' }
    if (a.action === 'lifecycle') {
      return { ...base, action: String(a.details.action ?? ''), target: String(a.details.target ?? ''), vars: a.details.vars, link: a.details.link ?? undefined, kind: (a.details.kind ?? 'employee') as Activity['kind'] }
    }
    const [action, kind] = LEGACY_ACTIONS[a.action] ?? [a.action, 'employee' as const]
    const row = a.employee_id ? rowsById.get(a.employee_id) : undefined
    const target = String(a.details.task ?? a.details.item ?? (row ? `${row.first_name} ${row.last_name}` : (a.details.name ?? '')))
    return { ...base, action, target, kind, link: a.employee_id ? `/employees/${a.employee_id}` : undefined }
  })

  const s = db.app_settings[0]
  const prefs = db.profiles.find((p) => p.id === ctx.userId)?.notification_prefs ?? {}
  return {
    currentUserId: ctx.userId,
    accounts,
    users: staff.map((e) => ({ id: e.id, employeeId: e.id, role: e.staff!, email: e.email })),
    employees: [...employees, ...staff],
    onboarding: onboarding.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    offboarding: offboarding.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    tasks,
    equipment: equipment.sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt) || a.assetId.localeCompare(b.assetId)),
    inventory: db.inventory.map((i) => ({ category: i.category as EquipmentCategory, status: equipmentStatus(i.status), total: Number(i.total) })),
    equipmentRequests: equipmentRequests.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    notifications: notifications.sort((a, b) => b.at.localeCompare(a.at)),
    activity: activity.sort((a, b) => b.at.localeCompare(a.at) || Number(b.id) - Number(a.id)),
    settings: {
      ...ctx.device,
      emailRetentionDays: s.mail_follow_days,
      reminderLeadDays: s.reminder_lead_days,
      requireManagerApprovalForClosure: s.require_manager_approval,
      retentionMonths: { standard: s.retention_standard_months, long: s.retention_long_months },
      notificationPrefs: { onboarding: true, equipment: true, approval: true, account: true, offboarding: true, task: true, ...prefs },
    },
  }
}
