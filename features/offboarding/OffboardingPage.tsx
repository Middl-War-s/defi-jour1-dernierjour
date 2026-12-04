import { departureCandidates } from '../../lib/selectors'
import { tr } from '../../lib/i18n/t'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from '../../lib/router'
import { AlertTriangle, BellRing, CheckCircle2, Lock, MailWarning, Plus, ServerCog, UserMinus } from 'lucide-react'
import { useStore, type NewDepartureForm } from '../../lib/store'
import type { DepartureReason } from '../../lib/types'
import { RetentionFields } from './Retention'
import { addDays, cn, daysFromToday, fmtDate, fullName, relativeDay, todayISO } from '../../lib/utils'
import { can, closureBlockers, notStartedYet, OFFBOARDING_STEPS, offboardingProgress, offboardingStatus, reminderDate, type OffboardingStatus } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Progress, SearchInput, Segmented, Select, StatCard, Textarea, useToast } from '../../components/ui'
import { OffboardingStatusBadge } from '../../components/status'

const REASONS: DepartureReason[] = ['Resignation', 'End of fixed-term contract', 'Retirement', 'Mutual agreement', 'Internal transfer', 'Dismissal']

export function OffboardingPage() {
  const { state, role, me } = useStore()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<'all' | OffboardingStatus>('all')
  const [q, setQ] = useState('')
  const T = todayISO()
  const canCreate = can(role, 'offboarding.create')

  const rows = useMemo(
    () =>
      state.offboarding
        .filter((c) => (role === 'manager' ? c.managerId === me.id : true))
        .map((c) => ({ c, e: state.employees.find((x) => x.id === c.employeeId)!, s: offboardingStatus(c), pct: offboardingProgress(c), blockers: closureBlockers(c, state.settings.requireManagerApprovalForClosure) }))
        .sort((a, b) => Number(!!a.c.completedAt) - Number(!!b.c.completedAt) || a.c.departureDate.localeCompare(b.c.departureDate)),
    [state, role, me.id],
  )
  const active = rows.filter((r) => !r.c.completedAt)
  const leavingSoon = active.filter((r) => r.c.departureDate >= T && daysFromToday(r.c.departureDate) <= 30)
  const awaitingClosure = active.filter((r) => r.c.step >= 3)
  const pendingIT = active.filter((r) => r.c.step === 1 || (r.c.step === 4 && r.blockers.length === 0) || !r.c.equipmentReturned)
  const completed = rows.filter((r) => r.c.completedAt)
  const reminders = active
    .filter((r) => !r.c.remindersSentAt)
    .map((r) => ({ ...r, date: reminderDate(r.c, state.settings.reminderLeadDays) }))
    .sort((a, b) => a.date.localeCompare(b.date))

  const shown = rows
    .filter((r) => filter === 'all' || r.s === filter)
    .filter((r) => !q.trim() || [fullName(r.e), r.e.title, r.c.reason].some((x) => x.toLowerCase().includes(q.trim().toLowerCase())))

  return (
    <>
      <PageHeader
        eyebrow={tr('Journey · Last day')}
        title={tr('Offboarding')}
        subtitle={tr('Departures, access review and mailbox follow-up until account closure. Accounts are never closed automatically: IT confirms after the follow-up period and approvals.')}
        actions={
          canCreate ? (
            <Button icon={Plus} onClick={() => setCreating(true)}>{tr('Declare departure')}</Button>
          ) : (
            <Badge icon={Lock}>{tr('Departures are declared by HR')}</Badge>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard icon={UserMinus} tone="danger" label={tr('Leaving soon')} value={leavingSoon.length} hint={tr('Next 30 days')} onClick={() => setFilter('all')} />
        <StatCard icon={MailWarning} tone="warning" label={tr('Accounts awaiting closure')} value={awaitingClosure.length} hint={tr('Follow-up period running')} onClick={() => setFilter('awaiting_closure')} />
        <StatCard icon={BellRing} tone="accent" label={tr('Upcoming reminders')} value={reminders.length} hint={tr('{n} days before closure', { n: state.settings.reminderLeadDays })} />
        <StatCard icon={ServerCog} tone="info" label={tr('Pending IT actions')} value={pendingIT.length} hint={tr('Access, equipment, closure')} />
        <StatCard icon={CheckCircle2} tone="success" label={tr('Completed departures')} value={completed.length} onClick={() => setFilter('completed')} />
      </div>

      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <Segmented
              label={tr('Filter departures')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: tr('All'), count: rows.length },
                { value: 'scheduled', label: tr('Scheduled'), count: rows.filter((r) => r.s === 'scheduled').length },
                { value: 'in_progress', label: tr('In progress'), count: rows.filter((r) => r.s === 'in_progress').length },
                { value: 'awaiting_closure', label: tr('Awaiting closure'), count: awaitingClosure.length },
                { value: 'completed', label: tr('Completed'), count: completed.length },
              ]}
            />
            <SearchInput label={tr('Search departures')} value={q} onChange={setQ} placeholder={tr('Search name or reason')} className="lg:w-56" />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon={UserMinus} title={tr('No departures here')} body={tr('Declared departures will appear in this list.')} />
          ) : (
            <ul>
              {shown.map(({ c, e, s, pct, blockers }) => {
                const dDays = daysFromToday(c.departureDate)
                const closureDue = !c.completedAt && daysFromToday(c.closureDate) <= 0
                return (
                  <li key={c.id}>
                    <Link to={`/offboarding/${c.id}`} className="flex flex-col gap-3 border-b border-line/70 px-5 py-4 transition-colors last:border-0 hover:bg-surface-2 sm:px-6 md:flex-row md:items-center">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar employee={e} size={42} />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-ink">{fullName(e)}</p>
                          <p className="truncate text-[12.5px] text-ink-2">
                            {tr(e.title)} · {tr(c.reason)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 md:w-[440px] md:flex-nowrap">
                        <div className="w-28">
                          <p className="text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Last day')}</p>
                          <p className={cn('text-[13.5px] font-semibold tabular', !c.completedAt && dDays >= 0 && dDays <= 10 ? 'text-danger' : 'text-ink')}>{fmtDate(c.departureDate)}</p>
                        </div>
                        <div className="min-w-[120px] flex-1">
                          <p className="mb-1 flex justify-between text-[12px]">
                            <span className="font-semibold text-ink-2">{c.completedAt ? tr('Done') : tr(OFFBOARDING_STEPS[c.step].title)}</span>
                            <span className="text-ink-3 tabular">{pct}%</span>
                          </p>
                          <Progress value={pct} size="sm" tone={c.completedAt ? 'success' : closureDue ? 'warning' : 'brand'} label={tr('{name} offboarding progress', { name: fullName(e) })} />
                        </div>
                        <div className="flex flex-col items-start gap-1">
                          <OffboardingStatusBadge status={s} />
                          {closureDue && blockers.length === 0 && <span className="flex items-center gap-1 text-[11.5px] font-semibold text-warning"><AlertTriangle className="size-3" aria-hidden />{tr('Ready to close')}</span>}
                        </div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={tr('Departure timeline')} subtitle={tr('Last days and planned account closures')} />
            <ol className="relative mx-6 mb-6 border-l border-line">
              {active
                .flatMap((r) => [
                  { date: r.c.departureDate, label: tr('{name} — last day', { name: fullName(r.e) }), to: `/offboarding/${r.c.id}`, kind: 'departure' as const },
                  { date: r.c.closureDate, label: tr('Mailbox closure — {name}', { name: fullName(r.e) }), to: `/offboarding/${r.c.id}`, kind: 'closure' as const },
                ])
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((ev, i) => {
                  const overdue = ev.date < T
                  return (
                    <li key={i} className="relative pb-4 pl-5 last:pb-0">
                      <span className={cn('absolute top-1.5 -left-[5px] size-2.5 rounded-full border-2 border-surface', overdue ? 'bg-warning' : ev.kind === 'departure' ? 'bg-danger' : 'bg-brand')} aria-hidden />
                      <Link to={ev.to} className="block hover:text-brand">
                        <p className="text-[13.5px] font-semibold text-ink">{ev.label}</p>
                        <p className={cn('text-[12px]', overdue ? 'font-semibold text-warning' : 'text-ink-3')}>
                          {`${fmtDate(ev.date)} · ${relativeDay(ev.date)}${overdue && ev.kind === 'closure' ? tr(' · follow-up period ended') : ''}`}
                        </p>
                      </Link>
                    </li>
                  )
                })}
            </ol>
          </Card>
          <Card>
            <CardHeader title={tr('Upcoming reminders')} subtitle={tr('Sent to IT and the manager {n} days before closure', { n: state.settings.reminderLeadDays })} />
            {reminders.length === 0 ? (
              <p className="px-6 pb-6 text-[13.5px] text-ink-3">{tr('No reminders scheduled.')}</p>
            ) : (
              <ul className="flex flex-col gap-2 px-5 pb-5 sm:px-6">
                {reminders.map((r) => (
                  <li key={r.c.id} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5">
                    <BellRing className="size-4 text-accent" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{fullName(r.e)}</span>
                    <span className="text-[12.5px] text-ink-3">{fmtDate(r.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <NewDepartureModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => navigate(`/offboarding/${id}`)} />
    </>
  )
}

function NewDepartureModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { state, actions, me } = useStore()
  const toast = useToast()
  const candidates = departureCandidates(state)
  const hrPeople = state.employees.filter((e) => e.staff === 'hr' || e.staff === 'admin')
  const itPeople = state.employees.filter((e) => e.staff === 'it' || e.staff === 'admin')
  const managers = state.employees.filter((e) => e.staff === 'manager' || e.staff === 'admin')
  const blank: NewDepartureForm = { employeeId: '', departureDate: addDays(todayISO(), 30), reason: 'Resignation', hrId: me.id, itId: itPeople[0]?.id ?? '', managerId: '', notes: '', retentionClass: 'standard', retentionReason: '' }
  const [f, setF] = useState<NewDepartureForm>(blank)
  const [err, setErr] = useState<Record<string, string>>({})
  const emp = state.employees.find((e) => e.id === f.employeeId)

  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.employeeId) e.employeeId = tr('Select the departing employee.')
    if (!f.departureDate) e.departureDate = tr('Choose the last working day.')
    else if (emp && f.departureDate < emp.startDate) e.departureDate = tr('The departure date is before the start date.')
    if (!f.managerId) e.managerId = tr('Select the manager.')
    if (!f.itId) e.itId = tr('Select the IT responsible.')
    if (f.retentionClass === 'long' && !f.retentionReason.trim()) e.retentionReason = tr('Give a reason for the long retention period.')
    setErr(e)
    if (Object.keys(e).length) {
      document.getElementById(`d-${Object.keys(e)[0]}`)?.focus()
      return
    }
    const id = await actions.createDeparture(f)
    if (!id) return
    toast({ tone: 'success', title: tr('Departure declared'), body: tr('{name} — IT and the manager have been notified.', { name: fullName(emp) }) })
    setF(blank)
    onClose()
    onCreated(id)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={tr('Declare a departure')}
      description={tr('Step 01 of the offboarding workflow. The access review is assigned to IT immediately.')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button icon={UserMinus} onClick={submit}>{tr('Declare departure')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Employee')} required error={err.employeeId} className="sm:col-span-2" htmlFor="d-employeeId">
          <Select
            id="d-employeeId"
            value={f.employeeId}
            invalid={!!err.employeeId}
            onChange={(ev) => {
              const e = state.employees.find((x) => x.id === ev.target.value)
              setF({ ...f, employeeId: ev.target.value, managerId: e?.managerId ?? '' })
              setErr({ ...err, employeeId: '' })
            }}
          >
            <option value="">{tr('Select an employee')}</option>
            {candidates.map((e) => (
              <option key={e.id} value={e.id} disabled={notStartedYet(e)}>
                {fullName(e)} — {tr(e.title)}
                {notStartedYet(e) ? ` · ${tr('not arrived yet (starts {date})', { date: fmtDate(e.startDate) })}` : ''}
              </option>
            ))}
          </Select>
        </Field>
        {emp && (
          <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3 sm:col-span-2">
            <Avatar employee={emp} size={36} />
            <div className="text-[13px]">
              <p className="font-semibold text-ink">
                {tr(emp.department)} · {tr(emp.title)}
              </p>
              <p className="text-ink-3">{tr('Since {date} · {n} assigned asset(s) to recover', { date: emp.startDate, n: state.equipment.filter((x) => x.assignedTo === emp.id).length })}</p>
            </div>
          </div>
        )}
        <Field label={tr('Last working day')} required error={err.departureDate} htmlFor="d-departureDate">
          <Input id="d-departureDate" type="date" value={f.departureDate} invalid={!!err.departureDate} onChange={(ev) => setF({ ...f, departureDate: ev.target.value })} />
        </Field>
        <Field label={tr('Departure reason')} required htmlFor="d-reason">
          <Select id="d-reason" value={f.reason} onChange={(ev) => setF({ ...f, reason: ev.target.value as DepartureReason })}>
            {REASONS.map((r) => (
              <option key={r} value={r}>{tr(r)}</option>
            ))}
          </Select>
        </Field>
        <Field label={tr('Manager')} required error={err.managerId} htmlFor="d-managerId">
          <Select id="d-managerId" value={f.managerId} invalid={!!err.managerId} onChange={(ev) => setF({ ...f, managerId: ev.target.value })}>
            <option value="">{tr('Select a manager')}</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {fullName(m)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr('HR responsible')} required htmlFor="d-hrId">
          <Select id="d-hrId" value={f.hrId} onChange={(ev) => setF({ ...f, hrId: ev.target.value })}>
            {hrPeople.map((m) => (
              <option key={m.id} value={m.id}>
                {fullName(m)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr('IT responsible')} required error={err.itId} htmlFor="d-itId">
          <Select id="d-itId" value={f.itId} invalid={!!err.itId} onChange={(ev) => setF({ ...f, itId: ev.target.value })}>
            {itPeople.map((m) => (
              <option key={m.id} value={m.id}>
                {fullName(m)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="rounded-xl border border-info/25 bg-info-soft px-4 py-3 text-[12.5px] text-info sm:col-span-1">{tr('Mailbox follow-up:')}{' '}<strong>{state.settings.emailRetentionDays}{' '}{tr('days')}</strong>{' '}{tr('after the last day (policy set by a System Administrator). Planned closure:')}{' '}{fmtDate(addDays(f.departureDate || todayISO(), state.settings.emailRetentionDays))}.
        </div>
        <RetentionFields idPrefix="d" value={f.retentionClass} reason={f.retentionReason} error={err.retentionReason} onChange={(retentionClass, retentionReason) => setF({ ...f, retentionClass, retentionReason })} />
        <Field label={tr('Notes')} hint={tr('Optional — handover details, context')} className="sm:col-span-2" htmlFor="d-notes">
          <Textarea id="d-notes" value={f.notes} onChange={(ev) => setF({ ...f, notes: ev.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}
