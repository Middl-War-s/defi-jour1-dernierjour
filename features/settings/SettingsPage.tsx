import { tr } from '../../lib/i18n/t'
import { useEffect, useState } from 'react'
import { Lock, Monitor, Moon, Save, Sun, Users } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Role } from '../../lib/types'
import { cn } from '../../lib/utils'
import { can, ROLE_LABEL } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, Input, PageHeader, Select, Switch, useToast } from '../../components/ui'

const ROLES: Role[] = ['hr', 'it', 'manager', 'admin']

export function SettingsPage() {
  const { state, actions, role, user } = useStore()
  const toast = useToast()
  const isAdmin = can(role, 'settings.workflow')
  const canManageUsers = can(role, 'users.manage')
  const s = state.settings
  const [retention, setRetention] = useState(String(s.emailRetentionDays))
  const [lead, setLead] = useState(String(s.reminderLeadDays))
  const [err, setErr] = useState<Record<string, string>>({})
  const [change, setChange] = useState<{ id: string; name: string; role: Role | null } | null>(null)

  useEffect(() => {
    setRetention(String(s.emailRetentionDays))
    setLead(String(s.reminderLeadDays))
  }, [s.emailRetentionDays, s.reminderLeadDays])

  const saveWorkflow = async () => {
    const e: Record<string, string> = {}
    const r = Number(retention)
    const l = Number(lead)
    if (!Number.isInteger(r) || r < 1 || r > 365) e.retention = tr('Enter a whole number of days between 1 and 365.')
    if (!Number.isInteger(l) || l < 1 || l > 60) e.lead = tr('Enter a whole number of days between 1 and 60.')
    else if (Number.isInteger(r) && l >= r) e.lead = tr('Reminders must be sent before the end of the follow-up period.')
    setErr(e)
    if (Object.keys(e).length) return
    if (await actions.updateSettings({ emailRetentionDays: r, reminderLeadDays: l })) {
      toast({ tone: 'success', title: tr('Workflow policy saved'), body: tr('Applies to departures declared from now on.') })
    }
  }

  const themes = [
    { v: 'light' as const, label: tr('Light'), icon: Sun },
    { v: 'dark' as const, label: tr('Dark'), icon: Moon },
    { v: 'system' as const, label: tr('System'), icon: Monitor },
  ]
  const accounts = [...state.accounts].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <>
      <PageHeader
        eyebrow={tr('Configuration')}
        title={tr('Settings')}
        subtitle={isAdmin ? tr('Personal preferences for everyone; workflow policy, users and roles for System Administrators.') : tr('Personal preferences for this device.')}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={tr('Appearance')} subtitle={tr('Choose how the app looks on this device')} />
          <div role="radiogroup" aria-label={tr('Theme')} className="grid grid-cols-3 gap-3 px-5 pb-6 sm:px-6">
            {themes.map((t) => {
              const Icon = t.icon
              const on = s.theme === t.v
              return (
                <button
                  key={t.v}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => actions.updateSettings({ theme: t.v })}
                  className={cn('flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-[13.5px] font-semibold transition-colors', on ? 'border-brand bg-brand-softer text-ink' : 'border-line text-ink-2 hover:border-line-strong')}
                >
                  <span className={cn('flex h-14 w-full items-center justify-center rounded-xl', t.v === 'dark' ? 'bg-[#0e1418] text-white' : t.v === 'light' ? 'border border-line bg-[#f3f4f6] text-[#2c2e33]' : 'bg-gradient-to-r from-[#f3f4f6] from-50% to-[#0e1418] to-50% text-brand')}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {t.label}
                </button>
              )
            })}
          </div>
        </Card>

        {isAdmin && (
          <Card>
            <CardHeader title={tr('Offboarding policy')} subtitle={tr('Mailbox follow-up and reminders')} />
            <div className="flex flex-col gap-4 px-5 pb-6 sm:px-6">
              <p className="rounded-xl bg-info-soft px-4 py-3 text-[12.5px] text-info">{tr('The email follow-up period is defined by company policy. Set it to the period approved by your HR, Legal and IT governance.')}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={tr('Email follow-up period (days)')} error={err.retention} hint={tr('Mailbox kept after the last day')} htmlFor="set-ret">
                  <Input id="set-ret" type="number" min={1} max={365} value={retention} invalid={!!err.retention} onChange={(e) => setRetention(e.target.value)} />
                </Field>
                <Field label={tr('Reminder lead time (days)')} error={err.lead} hint={tr('Before the planned closure')} htmlFor="set-lead">
                  <Input id="set-lead" type="number" min={1} max={60} value={lead} invalid={!!err.lead} onChange={(e) => setLead(e.target.value)} />
                </Field>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
                <div>
                  <p className="text-[14px] font-semibold text-ink">{tr('Require manager approval before closure')}</p>
                  <p className="text-[12.5px] text-ink-2">{tr('IT cannot confirm closure until the manager approves.')}</p>
                </div>
                <Switch
                  checked={s.requireManagerApprovalForClosure}
                  label={tr('Require manager approval before closure')}
                  onChange={async (v) => {
                    if (await actions.updateSettings({ requireManagerApprovalForClosure: v })) toast({ tone: 'success', title: tr('Policy updated') })
                  }}
                />
              </div>
              <Button icon={Save} className="self-start" onClick={saveWorkflow}>{tr('Save policy')}</Button>
            </div>
          </Card>
        )}

        {canManageUsers && (
          <Card className="xl:col-span-2">
            <CardHeader title={tr('Users & roles')} subtitle={tr('Accounts that can sign in and the role each one holds')} />
            {accounts.length === 0 ? (
              <EmptyState compact icon={Users} title={tr('No accounts yet')} />
            ) : (
              <ul className="border-t border-line">
                {accounts.map((a) => {
                  const self = a.id === user.id
                  const person = state.employees.find((x) => x.id === a.id)
                  return (
                    <li key={a.id} className="flex flex-col gap-3 border-b border-line/70 px-5 py-3.5 last:border-0 sm:flex-row sm:items-center sm:px-6">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar employee={person} size={36} />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-ink">
                            {a.name}
                            {self && <span className="font-normal text-ink-3"> · {tr('you')}</span>}
                          </p>
                          <p className="truncate text-[12.5px] text-ink-3">{a.email}</p>
                        </div>
                      </div>
                      {self ? (
                        <Badge icon={Lock}>{a.role ? tr(ROLE_LABEL[a.role]) : tr(a.newEmployee ? 'New employee' : 'No role')}</Badge>
                      ) : (
                        <Select
                          aria-label={tr('Role of {name}', { name: a.name })}
                          value={a.role ?? ''}
                          className="sm:w-64"
                          onChange={(ev) => setChange({ id: a.id, name: a.name, role: (ev.target.value || null) as Role | null })}
                        >
                          <option value="">{tr('No role (no access)')}</option>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {tr(ROLE_LABEL[r])}
                            </option>
                          ))}
                        </Select>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="flex items-center gap-2 border-t border-line px-6 py-3 text-[12.5px] text-ink-3">
              <Users className="size-4" aria-hidden />{' '}
              {tr('Accounts are created by an administrator in the authentication service; there is no self-registration. You cannot change your own role.')}
            </p>
          </Card>
        )}
      </div>
      <ConfirmDialog
        open={!!change}
        onClose={() => setChange(null)}
        title={tr('Change role?')}
        confirmLabel={tr('Confirm')}
        tone={change?.role ? 'primary' : 'destructive'}
        body={change && tr('{name} will have the role: {role}.', { name: change.name, role: change.role ? ROLE_LABEL[change.role] : 'No role (no access)' })}
        onConfirm={() => {
          if (!change) return
          const c = change
          void actions.setUserRole(c.id, c.role).then((saved) => saved && toast({ tone: 'success', title: tr('Role assigned') }))
        }}
      />
    </>
  )
}
