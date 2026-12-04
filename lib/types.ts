// Domain model used by the screens. Rows are mapped to these shapes in ./data/mappers.ts.

export type Role = 'hr' | 'it' | 'manager' | 'admin'

export type Department =
  | 'Engineering'
  | 'R&D'
  | 'Sales'
  | 'Marketing'
  | 'Service'
  | 'Human Resources'
  | 'IT'
  | 'Finance'
  | 'Operations'
  | 'Supply Chain'

export type EmploymentType = 'Permanent (CDI)' | 'Fixed-term (CDD)' | 'Apprenticeship' | 'Internship' | 'Contractor'

export type EmployeeStatus = 'active' | 'onboarding' | 'offboarding' | 'departed'

export interface Employee {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  title: string
  department: Department
  location: string
  managerId?: string
  startDate: string // ISO date
  employmentType: EmploymentType
  status: EmployeeStatus
  photo?: string // data URL uploaded by HR
  hue: number // avatar colour seed
  invitedAt?: string // their own access was e-mailed
  /** Set for application users (HR, IT, managers) who are not rows of the employee directory. */
  staff?: Role
  /** An onboarding of the current workflow is still open. */
  arrivalOpen?: boolean
}

export interface AppUser {
  id: string
  employeeId: string
  role: Role
  email: string
}

export interface Account {
  id: string
  email: string
  name: string
  role: Role | null
  newEmployee?: boolean // own access of an employee, without an internal role
}

export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskStatus = 'todo' | 'in_progress' | 'pending_approval' | 'done' | 'rejected'
export type Team = 'HR' | 'IT' | 'Manager'

export interface TaskComment {
  id: string
  authorId: string // employee id
  at: string
  text: string
}

export type MessageVars = Record<string, string | number | null>

export interface TaskEvent {
  at: string
  actorId: string
  text: string
  vars?: MessageVars
}

export interface Task {
  id: string
  title: string
  description: string
  caseId?: string
  caseType?: 'onboarding' | 'offboarding'
  stage?: number // onboarding stage index 0..5
  employeeId?: string // subject employee
  team: Team
  assigneeId: string // employee id of responsible person
  dueDate: string
  priority: Priority
  status: TaskStatus
  requiresApproval?: boolean
  approverId?: string
  submittedBy?: string // who asked for the approval
  system?: 'equipment' | 'account' // tasks driven by a workflow, not completed by hand
  comments: TaskComment[]
  history: TaskEvent[]
  createdAt: string
}

export interface ITRequirements {
  laptop: boolean
  laptopProfile: 'Standard' | 'Developer' | 'Engineering workstation'
  emailAccount: boolean
  software: string[]
  equipment: EquipmentCategory[]
  permissions: string[]
  notes: string
}

export type AccountStatus = 'not_requested' | 'pending' | 'created'

export interface AccountRequest {
  id: string
  status: 'pending' | 'approved' | 'refused'
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  note?: string
}

export interface OnboardingCase {
  id: string
  employeeId: string
  hrId: string
  itId: string
  managerId: string
  createdAt: string
  it: ITRequirements
  accountStatus: AccountStatus
  accountRequest?: AccountRequest // the latest one
  pausedAt?: string
  pauseReason?: string
  completedAt?: string
}

export type EquipmentCategory = 'Laptop' | 'Monitor' | 'Keyboard' | 'Headset' | 'Phone' | 'Docking station' | 'Badge'

export type EquipmentStatus = 'available' | 'reserved' | 'assigned' | 'unavailable' | 'maintenance'

export interface Equipment {
  id: string
  assetId: string
  name: string
  category: EquipmentCategory
  status: EquipmentStatus
  assignedTo?: string // employee id
  reservedFor?: string // equipment request id
  condition: 'New' | 'Excellent' | 'Good' | 'Fair' | 'Needs repair'
  location: string
  purchasedAt: string
}

export type EquipmentRequestStatus =
  | 'requested' // waiting for IT to check inventory
  | 'reserved'
  | 'assigned'
  | 'unavailable' // marked unavailable, purchase not yet requested
  | 'waiting_approval' // purchase request pending
  | 'purchase_approved' // ordered, waiting delivery
  | 'purchase_rejected'

export interface PurchaseRequest {
  id: string
  reference: string
  estimatedCost: number
  supplier: string
  justification: string
  approverId: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  decidedAt?: string
  decisionNote?: string
  expectedDelivery?: string
}

export interface EquipmentRequest {
  id: string
  caseId: string
  employeeId: string
  category: EquipmentCategory
  spec: string
  status: EquipmentRequestStatus
  equipmentId?: string
  purchase?: PurchaseRequest
  neededBy: string
  history: TaskEvent[]
  createdAt: string
}

export type DepartureReason = 'Resignation' | 'End of fixed-term contract' | 'Retirement' | 'Mutual agreement' | 'Internal transfer' | 'Dismissal'

export interface AccessItem {
  id: string
  system: string
  detail: string
  decision: 'pending' | 'revoke' | 'retain'
}

export type RetentionClass = 'standard' | 'long'

export interface OffboardingCase {
  id: string
  employeeId: string
  departureDate: string
  reason: DepartureReason
  hrId: string
  itId: string
  managerId: string
  createdAt: string
  step: number // 0..5 — index of the current step; 5 + completedAt = done
  access: AccessItem[]
  forwardingTo?: string // employee id receiving mail follow-up
  autoReply: boolean
  retentionDays: number // snapshot of policy at declaration time
  retentionClass: RetentionClass // how long personal data is kept after closure
  retentionReason?: string
  retentionUntil?: string // set when the accounts are closed
  anonymizedAt?: string
  closureDate: string // departureDate + retentionDays
  remindersSentAt?: string
  managerApprovedAt?: string
  accountClosedAt?: string
  equipmentReturned: boolean
  completedAt?: string
  notes: string
}

export type NotificationCategory = 'onboarding' | 'equipment' | 'approval' | 'account' | 'offboarding' | 'task'

export interface AppNotification {
  id: string
  category: NotificationCategory
  title: string
  body: string
  vars?: MessageVars
  at: string
  readBy: string[] // user ids
  roles: Role[] // audience
  link?: string
  tone?: 'info' | 'success' | 'warning' | 'danger'
}

export interface Activity {
  id: string
  at: string
  actorId: string // employee id, or 'system'
  action: string
  target: string
  vars?: MessageVars
  link?: string
  kind: 'onboarding' | 'offboarding' | 'equipment' | 'task' | 'employee' | 'settings' | 'account'
}

export interface Settings {
  theme: 'light' | 'dark' | 'system'
  emailRetentionDays: number
  reminderLeadDays: number
  requireManagerApprovalForClosure: boolean
  retentionMonths: Record<RetentionClass, number>
  notificationPrefs: Record<NotificationCategory, boolean>
  sidebarCollapsed: boolean
}

export interface InventoryTotal {
  category: EquipmentCategory
  status: EquipmentStatus
  total: number
}

export interface AppState {
  currentUserId: string
  accounts: Account[]
  inventory: InventoryTotal[]
  users: AppUser[]
  employees: Employee[]
  onboarding: OnboardingCase[]
  offboarding: OffboardingCase[]
  tasks: Task[]
  equipment: Equipment[]
  equipmentRequests: EquipmentRequest[]
  notifications: AppNotification[]
  activity: Activity[]
  settings: Settings
}
