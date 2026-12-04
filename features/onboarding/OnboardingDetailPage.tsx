import { tr } from '../../lib/i18n/t'
import { useState } from 'react'
import { Link, useParams } from '../../lib/router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ChevronDown, KeyRound, Laptop, Mail, MapPin, Phone, ShieldCheck, UserRoundCog } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Task } from '../../lib/types'
import { cn, fmtDate, fullName, timeAgo } from '../../lib/utils'
import { can, ONBOARDING_STAGES, onboardingProgress, onboardingStatus } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, KeyValue, PageTitle, ProgressRing, useToast } from '../../components/ui'
import { OnboardingStatusBadge, RequestStatusBadge } from '../../components/status'
import { JourneyTimeline } from '../../components/journey'
import { StageModal } from '../../components/StageModal'
import { TaskDrawer, TaskRow } from '../../components/tasks'
import { RequestDialog } from '../equipment/RequestDialog'
import { NotFound } from '../auth/NotFound'

export function OnboardingDetailPage() {
  const { id } = useParams()
  const { state, actions, role } = useStore()
  const toast = useToast()
  const [stage, setStage] = useState<number | null>(null)
  const [taskId, setTaskId] = useState<string | null>(null)
  const [reqId, setReqId] = useState<string | null>(null)
  const [confirmAccounts, setConfirmAccounts] = useState(false)
  const c = state.onboarding.find((x) => x.id === id)
  const p = c ? onboardingProgress(state, c.id) : null
  const [open, setOpen] = useState<Record<number, boolean>>(() => (p ? { [p.currentStage]: true } : {}))

  if (!c || !p) return <NotFound title={tr('Onboarding file not found')} />
  const e = state.employees.find((x) => x.id === c.employeeId)!
  const s = onboardingStatus(state, c)
  const people = [
    { role: 'Manager', emp: state.employees.find((x) => x.id === c.managerId) },
    { role: 'HR responsible', emp: state.employees.find((x) => x.id === c.hrId) },
    { role: 'IT responsible', emp: state.employees.find((x) => x.id === c.itId) },
  ]
  const tasks = state.tasks.filter((t) => t.caseId === c.id)
  const reqs = state.equipmentRequests.filter((r) => r.caseId === c.id)
  const activity = state.activity.filter((a) => a.link?.includes(c.id) || tr(a.target, a.vars).includes(fullName(e))).slice(0, 8)
  const ringTone = s.status === 'completed' ? 'var(--success)' : s.status === 'waiting' ? 'var(--warning)' : 'var(--brand)'

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title={fullName(e)} />
      <Link to="/onboarding" className="inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 hover:text-brand">
        <ArrowLeft className="size-4" aria-hidden />{' '}{tr('Onboarding')}</Link>

      {/* Profile header */}
      <Card className="overflow-hidden">
        <div className="h-20 bg-brand-ink airflow sm:h-24" aria-hidden />
        <div className="flex flex-col gap-5 px-5 pb-6 sm:flex-row sm:items-end sm:px-8">
          <Avatar employee={e} size={96} className="-mt-12 ring-4 ring-surface" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink">{fullName(e)}</h1>
              <OnboardingStatusBadge status={s.status} />
            </div>
            <p className="mt-0.5 text-[15px] text-ink-2">
              {tr(e.title)} · {tr(e.department)}
            </p>
            {s.reason && <p className="mt-1 text-[13px] font-semibold text-warning">{tr('On hold — {reason}', { reason: s.reason })}</p>}
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-line px-4 py-3">
            <ProgressRing value={p.pct} size={58} stroke={5} tone={ringTone} />
            <div>
              <p className="text-[13px] font-semibold text-ink">{tr('Onboarding progress')}</p>
              <p className="text-[12.5px] text-ink-3">
                {tr('{from} of {n} tasks', { from: p.done, n: p.total })} · {tr('Stage {n}', { n: ONBOARDING_STAGES[p.currentStage].number })}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Journey tracker */}
      <Card>
        <CardHeader title={tr('Journey timeline')} subtitle={tr('Select a stage to see and complete its tasks.')} />
        <div className="px-5 pb-5 sm:px-6">
          <JourneyTimeline stages={p.stages} current={s.status === 'completed' ? undefined : p.currentStage} onSelect={setStage} compact />
        </div>
      </Card>

      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-6">
          {/* Checklist */}
          <Card>
            <CardHeader title={tr('Task checklist')} subtitle={tr('{from}/{n} completed', { from: p.done, n: p.total })} />
            <div className="border-t border-line">
              {ONBOARDING_STAGES.map((st, i) => {
                const stTasks = tasks.filter((t) => t.stage === i)
                const isOpen = !!open[i]
                return (
                  <div key={st.number} className="border-b border-line last:border-0">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
                      className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-surface-2 sm:px-6"
                    >
                      <span className={cn('flex size-7 items-center justify-center rounded-full text-[12px] font-bold tabular', p.stages[i].pct === 100 ? 'bg-success-soft text-success' : i === p.currentStage ? 'bg-brand-soft text-brand' : 'bg-surface-3 text-ink-3')}>{st.number}</span>
                      <span className="flex-1 text-[14.5px] font-semibold text-ink">{tr(st.title)}</span>
                      <span className="text-[12.5px] text-ink-3 tabular">
                        {p.stages[i].done}/{p.stages[i].total}
                      </span>
                      <ChevronDown className={cn('size-4 text-ink-3 transition-transform', isOpen && 'rotate-180')} aria-hidden />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden border-t border-line/60 bg-surface-2/40">
                          {stTasks.map((t) => (
                            <TaskRow key={t.id} task={t} onOpen={(x: Task) => setTaskId(x.id)} showEmployee={false} dense />
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Equipment */}
          <Card>
            <CardHeader title={tr('Equipment status')} subtitle={reqs.length ? tr('{from} of {n} assigned', { from: reqs.filter((r) => r.status === 'assigned').length, n: reqs.length }) : tr('No equipment requested')} action={<Link to="/equipment" className="text-[13px] font-semibold text-brand hover:underline">{tr('Inventory')}</Link>} />
            {reqs.length === 0 ? (
              <EmptyState compact icon={Laptop} title={tr('No equipment requested')} body={tr('The IT equipment step was completed automatically.')} />
            ) : (
              <ul className="border-t border-line">
                {reqs.map((r) => {
                  const item = state.equipment.find((x) => x.id === r.equipmentId)
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => setReqId(r.id)} className="flex w-full flex-wrap items-center gap-3 border-b border-line/70 px-5 py-3.5 text-left transition-colors last:border-0 hover:bg-surface-2 sm:px-6">
                        <span className="flex size-9 items-center justify-center rounded-xl bg-surface-3 text-ink-2">
                          <Laptop className="size-4" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-ink">{tr(r.category)}</span>
                          <span className="block truncate text-[12.5px] text-ink-3">{item ? `${item.assetId} · ${item.name}` : tr(r.spec)}</span>
                        </span>
                        <RequestStatusBadge status={r.status} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={tr('Employment information')} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 px-5 pb-6 sm:px-6">
              <KeyValue label={tr('Start date')}>{fmtDate(e.startDate)}</KeyValue>
              <KeyValue label={tr('Contract')}>{tr(e.employmentType)}</KeyValue>
              <KeyValue label={tr('Department')}>{tr(e.department)}</KeyValue>
              <KeyValue label={tr('Request created')}>{fmtDate(c.createdAt)}</KeyValue>
              <div className="col-span-2 flex flex-col gap-2 border-t border-line pt-4 text-[13.5px] text-ink-2">
                <span className="flex items-center gap-2"><Mail className="size-4 text-ink-3" aria-hidden /> {e.email}</span>
                {e.phone && <span className="flex items-center gap-2"><Phone className="size-4 text-ink-3" aria-hidden /> {e.phone}</span>}
                <span className="flex items-center gap-2"><MapPin className="size-4 text-ink-3" aria-hidden /> {tr(e.location)}</span>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title={tr('Account status')} subtitle={tr('Directory identity, mailbox and access')} />
            <div className="flex flex-col gap-3 px-5 pb-6 sm:px-6">
              <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                <span className="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
                  <KeyRound className="size-4 text-ink-3" aria-hidden />{' '}{tr('Email & directory')}</span>
                {c.accountStatus === 'created' ? <Badge tone="success">{tr('Created')}</Badge> : c.accountStatus === 'pending' ? <Badge tone="warning">{tr('Pending IT')}</Badge> : <Badge>{tr('Not requested')}</Badge>}
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                <span className="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
                  <ShieldCheck className="size-4 text-ink-3" aria-hidden />{' '}{tr('Access rights')}</span>
                {(() => {
                  const t = tasks.find((x) => x.title === 'Assign access rights')
                  return t?.status === 'done' ? <Badge tone="success">{tr('Granted')}</Badge> : t?.status === 'pending_approval' ? <Badge tone="warning">{tr('Awaiting approval')}</Badge> : t?.status === 'rejected' ? <Badge tone="danger">{tr('Rejected')}</Badge> : <Badge>{tr('Not granted')}</Badge>
                })()}
              </div>
              <p className="text-[12.5px] text-ink-3">{tr('Software')} : {c.it.software.map((x) => tr(x)).join(', ') || '—'}{c.it.permissions.length ? ` · ${tr('Permissions')} : ${c.it.permissions.map((x) => tr(x)).join(', ')}` : ''}</p>
              {c.accountStatus === 'pending' && can(role, 'account.manage') && (
                <Button icon={UserRoundCog} onClick={() => setConfirmAccounts(true)}>{tr('Confirm account creation')}</Button>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={tr('Assigned people')} />
            <ul className="flex flex-col gap-1 px-3 pb-4">
              {people.map((x) => (
                <li key={x.role}>
                  <Link to={`/employees/${x.emp?.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2">
                    <Avatar employee={x.emp} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold text-ink">{fullName(x.emp)}</span>
                      <span className="block text-[12.5px] text-ink-3">{tr(x.role)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title={tr('Activity history')} />
            {activity.length === 0 ? (
              <p className="px-6 pb-6 text-[13.5px] text-ink-3">{tr('No activity yet.')}</p>
            ) : (
              <ol className="relative mx-6 mb-6 border-l border-line">
                {activity.map((a) => {
                  const actor = state.employees.find((x) => x.id === a.actorId)
                  return (
                    <li key={a.id} className="relative pb-4 pl-5 last:pb-0">
                      <span className="absolute top-1.5 -left-[5px] size-2.5 rounded-full border-2 border-surface bg-accent-bright" aria-hidden />
                      <p className="text-[13.5px] text-ink">
                        <span className="font-semibold">{a.actorId === 'system' ? tr('System') : fullName(actor)}</span> {tr(a.action, a.vars)} {tr(a.target, a.vars)}
                      </p>
                      <p className="text-[12px] text-ink-3">{timeAgo(a.at)}</p>
                    </li>
                  )
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <StageModal stage={stage} caseId={c.id} onClose={() => setStage(null)} onOpenTask={(t) => setTaskId(t.id)} />
      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} />
      <RequestDialog requestId={reqId} onClose={() => setReqId(null)} />
      <ConfirmDialog
        open={confirmAccounts}
        onClose={() => setConfirmAccounts(false)}
        title={tr('Confirm account creation?')}
        confirmLabel={tr('Confirm creation')}
        body={
          <>{tr('Record that the directory identity and mailbox for')}{' '}<strong className="text-ink">{fullName(e)}</strong>{' '}{tr('have been created. This app does not create them in an external system.')}</>
        }
        onConfirm={() => {
          void actions.createAccounts(c.id).then((saved) => saved && toast({ tone: 'success', title: tr('Accounts recorded as created'), body: tr('The “Create employee accounts” task is completed.') }))
        }}
      />
    </div>
  )
}
