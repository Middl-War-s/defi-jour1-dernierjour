// Row types of the tables the app reads. tests/schema.test.ts checks every column
// listed in COLUMNS against the migrated database.

import type { MessageVars } from '../types'

export const COLUMNS = {
  app_settings: ['id', 'mail_follow_days', 'reminder_lead_days', 'require_manager_approval', 'retention_standard_months', 'retention_long_months', 'company_domain'],
  profiles: ['id', 'email', 'full_name', 'role', 'notification_prefs', 'created_at'],
  employees: ['id', 'first_name', 'last_name', 'personal_email', 'work_email', 'phone', 'department', 'job_title', 'location', 'employment_type', 'photo_path', 'start_date', 'end_date', 'manager_id', 'user_id', 'invited_at', 'created_at'],
  onboardings: ['id', 'employee_id', 'status', 'flow_version', 'hr_id', 'it_id', 'it_requirements', 'account_status', 'paused_at', 'pause_reason', 'completed_at', 'created_at', 'updated_at'],
  account_requests: ['id', 'onboarding_id', 'status', 'requested_by', 'requested_at', 'decided_by', 'decided_at', 'note'],
  offboardings: ['id', 'employee_id', 'status', 'departure_date', 'mail_closure_date', 'reason', 'flow_version', 'hr_id', 'it_id', 'manager_id', 'step', 'forwarding_to', 'auto_reply', 'retention_days', 'reminders_sent_at', 'manager_approved_at', 'account_closed_at', 'equipment_returned', 'completed_at', 'notes', 'retention_class', 'retention_reason', 'retention_until', 'anonymized_at', 'created_at', 'updated_at'],
  tasks: ['id', 'onboarding_id', 'offboarding_id', 'employee_id', 'template_key', 'title', 'description', 'assigned_role', 'assignee_id', 'status', 'due_date', 'stage', 'priority', 'requires_approval', 'approver_id', 'submitted_by', 'system_kind', 'created_at'],
  task_comments: ['id', 'task_id', 'author_id', 'body', 'created_at'],
  task_events: ['id', 'task_id', 'actor_id', 'message', 'vars', 'created_at'],
  equipment: ['id', 'type', 'label', 'serial_number', 'status', 'employee_id', 'asset_tag', 'category', 'reserved_for', 'condition', 'location', 'purchased_at', 'created_at'],
  equipment_requests: ['id', 'onboarding_id', 'employee_id', 'item', 'status', 'flow_status', 'category', 'equipment_id', 'needed_by', 'created_at'],
  purchase_requests: ['id', 'request_id', 'reference', 'estimated_cost', 'supplier', 'justification', 'approver_id', 'status', 'created_at', 'decided_at', 'decision_note', 'expected_delivery'],
  equipment_request_events: ['id', 'request_id', 'actor_id', 'message', 'vars', 'created_at'],
  offboarding_access_items: ['id', 'offboarding_id', 'position', 'system', 'detail', 'decision'],
  notifications: ['id', 'recipient_id', 'type', 'title', 'body', 'link', 'tone', 'data', 'read_at', 'created_at'],
  activity_logs: ['id', 'employee_id', 'actor_id', 'action', 'details', 'created_at'],
} as const

export type Table = keyof typeof COLUMNS

type Text = string
type N = string | null

interface Rows {
  app_settings: { id: number; mail_follow_days: number; reminder_lead_days: number; require_manager_approval: boolean; retention_standard_months: number; retention_long_months: number; company_domain: Text }
  profiles: { id: Text; email: Text; full_name: N; role: N; notification_prefs: Record<string, boolean> | null; created_at: Text }
  employees: { id: Text; first_name: Text; last_name: Text; personal_email: N; work_email: N; phone: N; department: Text; job_title: N; location: N; employment_type: N; photo_path: N; start_date: Text; end_date: N; manager_id: N; user_id: N; invited_at: N; created_at: Text }
  onboardings: { id: Text; employee_id: Text; status: Text; flow_version: number | null; hr_id: N; it_id: N; it_requirements: object | null; account_status: N; paused_at: N; pause_reason: N; completed_at: N; created_at: Text; updated_at: Text }
  account_requests: { id: Text; onboarding_id: Text; status: Text; requested_by: N; requested_at: Text; decided_by: N; decided_at: N; note: N }
  offboardings: { id: Text; employee_id: Text; status: Text; departure_date: Text; mail_closure_date: N; reason: N; flow_version: number | null; hr_id: N; it_id: N; manager_id: N; step: number | null; forwarding_to: N; auto_reply: boolean | null; retention_days: number | null; reminders_sent_at: N; manager_approved_at: N; account_closed_at: N; equipment_returned: boolean | null; completed_at: N; notes: N; retention_class: N; retention_reason: N; retention_until: N; anonymized_at: N; created_at: Text; updated_at: Text }
  tasks: { id: Text; onboarding_id: N; offboarding_id: N; employee_id: Text; template_key: N; title: Text; description: N; assigned_role: Text; assignee_id: N; status: Text; due_date: N; stage: number | null; priority: N; requires_approval: boolean; approver_id: N; submitted_by: N; system_kind: N; created_at: Text }
  task_comments: { id: Text; task_id: Text; author_id: N; body: Text; created_at: Text }
  task_events: { id: number; task_id: Text; actor_id: N; message: Text; vars: MessageVars; created_at: Text }
  equipment: { id: Text; type: Text; label: Text; serial_number: N; status: Text; employee_id: N; asset_tag: N; category: N; reserved_for: N; condition: N; location: N; purchased_at: N; created_at: Text }
  equipment_requests: { id: Text; onboarding_id: Text; employee_id: Text; item: Text; status: Text; flow_status: N; category: N; equipment_id: N; needed_by: N; created_at: Text }
  purchase_requests: { id: Text; request_id: Text; reference: Text; estimated_cost: number; supplier: Text; justification: Text; approver_id: N; status: Text; created_at: Text; decided_at: N; decision_note: N; expected_delivery: N }
  equipment_request_events: { id: number; request_id: Text; actor_id: N; message: Text; vars: MessageVars; created_at: Text }
  offboarding_access_items: { id: Text; offboarding_id: Text; position: number; system: Text; detail: Text; decision: Text }
  notifications: { id: Text; recipient_id: Text; type: Text; title: Text; body: N; link: N; tone: N; data: { title?: string; body?: string; vars?: MessageVars } | null; read_at: N; created_at: Text }
  activity_logs: { id: number; employee_id: N; actor_id: N; action: Text; details: { action?: string; target?: string; kind?: string; link?: string; vars?: MessageVars; task?: string; item?: string; name?: string }; created_at: Text }
}

export type Row<T extends Table> = Rows[T]

export type Database = { [T in Table]: Rows[T][] } & { inventory: { category: string; status: string; total: number }[] }
