import type { AppNotification, AppState, Role, Task } from './types'
import { isOverdue, teamForRole } from './workflow'

/** People with an employee record (staff accounts without one are only offered as assignees). */
export function directory(s: AppState) {
  return s.employees.filter((e) => !e.staff)
}

/** Everyone with an employee record and no departure file yet. */
export function departureCandidates(s: AppState) {
  return directory(s).filter((e) => !s.offboarding.some((c) => c.employeeId === e.id))
}

export function visibleNotifications(s: AppState, role: Role): AppNotification[] {
  return s.notifications.filter((n) => (role === 'admin' || n.roles.includes(role)) && s.settings.notificationPrefs[n.category] !== false)
}

export function unreadCount(s: AppState, role: Role, userId: string) {
  return visibleNotifications(s, role).filter((n) => !n.readBy.includes(userId)).length
}

/** Tasks the current user must act on: assigned to them, or for their team. */
export function myTasks(s: AppState, empId: string): Task[] {
  return s.tasks.filter((t) => t.assigneeId === empId && t.status !== 'done')
}

export function approvalsFor(s: AppState, role: Role, empId: string) {
  const tasks = s.tasks.filter((t) => t.status === 'pending_approval' && (role === 'admin' || t.approverId === empId || (role === 'manager' && !t.approverId)))
  const purchases = s.equipmentRequests.filter((r) => r.status === 'waiting_approval' && r.purchase && (role === 'admin' || r.purchase.approverId === empId))
  const closures = s.offboarding.filter((c) => !c.completedAt && c.step >= 3 && !c.managerApprovedAt && s.settings.requireManagerApprovalForClosure && (role === 'admin' || c.managerId === empId))
  return { tasks, purchases, closures, total: tasks.length + purchases.length + closures.length }
}

export function pendingApprovalsAll(s: AppState) {
  return (
    s.tasks.filter((t) => t.status === 'pending_approval').length +
    s.equipmentRequests.filter((r) => r.status === 'waiting_approval').length +
    s.offboarding.filter((c) => !c.completedAt && c.step >= 3 && !c.managerApprovedAt && s.settings.requireManagerApprovalForClosure).length
  )
}

export function openITRequests(s: AppState) {
  return s.equipmentRequests.filter((r) => r.status !== 'assigned' && r.status !== 'purchase_rejected')
}

export function overdueTasks(s: AppState, role?: Role) {
  const team = role ? teamForRole(role) : null
  return s.tasks.filter((t) => isOverdue(t) && (!team || t.team === team))
}
