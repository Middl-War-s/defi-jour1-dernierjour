import { plural, tr } from '../../lib/i18n/t'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from '../../lib/router'
import { motion } from 'framer-motion'
import { ArrowLeft, BellRing, Check, CheckCircle2, CircleAlert, Lock, MailCheck, PackageCheck, Send, ShieldCheck, ShieldX, ThumbsUp, Trash2 } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Task } from '../../lib/types'
import { cn, daysFromToday, fmtDate, fmtDateTime, fullName, relativeDay } from '../../lib/utils'
import { can, closureBlockers, OFFBOARDING_STEPS, offboardingProgress, offboardingStatus, reminderDate } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, Field, KeyValue, PageTitle, ProgressRing, Select, Switch, useToast } from '../../components/ui'
import { OffboardingStatusBadge } from '../../components/status'
import { TaskDrawer, TaskRow } from '../../components/tasks'
import { NotFound } from '../auth/NotFound'
import { RetentionCard } from './Retention'

export function OffboardingDetailPage() {
  const { id } = useParams()
  const { state, actions, role, me } = useStore()
  const toast = useToast()
  const [taskId, setTaskId] = useState<string | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmReturn, setConfirmReturn] = useState(false)
  const c = state.offboarding.find((x) => x.id === id)
  const [fwd, setFwd] = useState(c?.forwardingTo ?? c?.managerId ?? '')
  const [autoReply, setAutoReply] = useState(c?.autoReply ?? true)

  if (!c) return <NotFound title={tr('Offboarding file not found')} />
  const e = state.employees.find((x) => x.id === c.employeeId)!
  const s = offboardingStatus(c)
  const pct = offboardingProgress(c)
  const isIT = can(role, 'closure.confirm')
  const isManager = role === 'manager' && c.managerId === me.id
  const isAdmin = role === 'admin'
  const blockers = closureBlockers(c, state.settings.requireManagerApprovalForClosure)
  const remindOn = reminderDate(c, state.settings.reminderLeadDays)
  const tasks = state.tasks.filter((t) => t.caseId === c.id)
  const assets = state.equipment.filter((x) => x.assignedTo === c.employeeId)
  const people = [
    { role: 'Manager', emp: state.employees.find((x) => x.id === c.managerId) },
    { role: 'HR responsible', emp: state.employees.find((x) => x.id === c.hrId) },
    { role: 'IT responsible', emp: state.employees.find((x) => x.id === c.itId) },
  ]
  const forwardOptions = state.employees.filter((x) => x.status !== 'departed' && x.id !== c.employeeId && x.email)
  const stepState = (i: number) => (c.completedAt || i < c.step ? 'done' : i === c.step ? 'current' : 'upcoming')

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title={fullName(e)} />
      <Link to="/offboarding" className="inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 hover:text-brand">
        <ArrowLeft className="size-4" aria-hidden />{' '}{tr('Offboarding')}</Link>

      <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
        <Avatar employee={e} size={72} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-bold tracking-[-0.02em] text-ink">{fullName(e)}</h1>
            <OffboardingStatusBadge status={s} />
          </div>
          <p className="text-[14.5px] text-ink-2">
            {tr(e.title)} · {tr(e.department)} · {tr(c.reason)}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
            <span className="text-ink-3">{tr('Last day')}{' '}<strong className="text-ink">{fmtDate(c.departureDate)}</strong> ({relativeDay(c.departureDate)})
            </span>
            <span className="text-ink-3">{tr('Planned mailbox closure')}{' '}<strong className="text-ink">{fmtDate(c.closureDate)}</strong>
            </span>
          </div>
        </div>
        <ProgressRing value={pct} size={64} stroke={5} tone={c.completedAt ? 'var(--success)' : 'var(--brand)'} />
      </Card>

      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title={tr('Offboarding workflow')} subtitle={tr('Six steps from declaration to completion')} />
          <ol className="px-5 pb-6 sm:px-6">
            {OFFBOARDING_STEPS.map((step, i) => {
              const st = stepState(i)
              return (
                <li key={step.number} className="relative flex gap-4 pb-2">
                  {i < OFFBOARDING_STEPS.length - 1 && <span aria-hidden className={cn('absolute top-10 bottom-0 left-[19px] w-[2px]', st === 'done' ? 'bg-success' : 'bg-line')} />}
                  <span
                    className={cn(
                      'relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-bold tabular',
                      st === 'done' ? 'border-success bg-success text-white dark:text-[#0e1418]' : st === 'current' ? 'border-brand bg-surface text-brand shadow-[0_0_0_5px_var(--brand-soft)]' : 'border-line-strong bg-surface text-ink-3',
                    )}
                    aria-hidden
                  >
                    {st === 'done' ? <Check className="size-4" strokeWidth={3} /> : step.number}
                  </span>
                  <div className={cn('min-w-0 flex-1 pb-6', st === 'upcoming' && 'opacity-60')}>
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      <h3 className="text-[15.5px] font-semibold text-ink">{tr(step.title)}</h3>
                      <Badge tone="neutral">{tr(step.owner)}</Badge>
                      <span className="sr-only">{st === 'done' ? tr('Completed') : st === 'current' ? tr('Current step') : tr('Upcoming')}</span>
                      {st === 'current' && <Badge tone="brand">{tr('Current')}</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-ink-2">{tr(step.summary)}</p>
                    <motion.div layout className="mt-3">
                      {i === 0 && (
                        <p className="text-[13px] text-ink-3">
                          {tr('Declared {from} by {name}.', { from: fmtDateTime(c.createdAt), name: fullName(state.employees.find((x) => x.id === c.hrId)) })}{c.notes ? ` “${c.notes}”` : ''}
                        </p>
                      )}

                      {i === 1 && (st !== 'upcoming') && (
                        <div className="overflow-hidden rounded-xl border border-line">
                          <ul className="divide-y divide-line">
                            {c.access.map((a) => (
                              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                                <div className="min-w-0">
                                  <p className="text-[13.5px] font-semibold text-ink">{tr(a.system)}</p>
                                  <p className="text-[12px] text-ink-3">{tr(a.detail)}</p>
                                </div>
                                {st === 'current' && isIT ? (
                                  <div role="radiogroup" aria-label={tr('Decision for {item}', { item: tr(a.system) })} className="flex rounded-lg bg-surface-3 p-0.5">
                                    {(['revoke', 'retain'] as const).map((d) => (
                                      <button
                                        key={d}
                                        type="button"
                                        role="radio"
                                        aria-checked={a.decision === d}
                                        onClick={() => actions.setAccessDecision(c.id, a.id, d)}
                                        className={cn('flex h-7 items-center gap-1 rounded-md px-2.5 text-[12px] font-semibold transition-colors', a.decision === d ? (d === 'revoke' ? 'bg-surface text-danger shadow-soft' : 'bg-surface text-brand shadow-soft') : 'text-ink-3 hover:text-ink')}
                                      >
                                        {d === 'revoke' ? <ShieldX className="size-3.5" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />}
                                        {d === 'revoke' ? tr('Revoke') : tr('Keep for follow-up')}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <Badge tone={a.decision === 'revoke' ? 'danger' : a.decision === 'retain' ? 'brand' : 'neutral'} icon={a.decision === 'revoke' ? ShieldX : a.decision === 'retain' ? ShieldCheck : CircleAlert}>
                                    {a.decision === 'revoke' ? tr('Revoke at departure') : a.decision === 'retain' ? tr('Kept for follow-up') : tr('Pending review')}
                                  </Badge>
                                )}
                              </li>
                            ))}
                          </ul>
                          {st === 'current' && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-4 py-3">
                              <p className="text-[12.5px] text-ink-3">{tr('{n} decision(s) pending', { n: c.access.filter((a) => a.decision === 'pending').length })}</p>
                              {isIT ? (
                                <Button size="sm" icon={CheckCircle2} disabled={c.access.some((a) => a.decision === 'pending')} onClick={async () => { if (await actions.completeAccessReview(c.id)) toast({ tone: 'success', title: tr('Access review completed') }) }}>{tr('Complete access review')}</Button>
                              ) : (
                                <span className="flex items-center gap-1 text-[12.5px] text-ink-3"><Lock className="size-3.5" aria-hidden />{' '}{tr('Performed by IT')}</span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {i === 2 && st !== 'upcoming' && (
                        <div className="rounded-xl border border-line p-4">
                          <p className="mb-3 rounded-lg bg-info-soft px-3 py-2 text-[12.5px] text-info">{tr('The mailbox is not closed immediately. It stays accessible for')}{' '}<strong>{c.retentionDays}{' '}{tr('days')}</strong>{' '}{tr('after the last day (company policy, configurable by a System Administrator) — until')}{' '}<strong>{fmtDate(c.closureDate)}</strong>.
                          </p>
                          {st === 'current' && (isIT || isManager || isAdmin) ? (
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                              <Field label={tr('Forward incoming email to')} className="flex-1" htmlFor="fwd">
                                <Select id="fwd" value={fwd} onChange={(ev) => setFwd(ev.target.value)}>
                                  {forwardOptions.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {fullName(p)} — {tr(p.title)}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <div className="flex h-10 items-center gap-3">
                                <Switch checked={autoReply} onChange={setAutoReply} label={tr('Automatic reply')} />
                                <span className="text-[13px] font-medium text-ink">{tr('Auto-reply')}</span>
                              </div>
                              <Button icon={MailCheck} onClick={async () => { if (await actions.saveEmailFollowup(c.id, fwd, autoReply)) toast({ tone: 'success', title: tr('Email follow-up configured'), body: tr('Forwarding to {name} (recorded in the file; apply it in the mail system)', { name: fullName(state.employees.find((x) => x.id === fwd)) }) }) }}>{tr('Save follow-up')}</Button>
                            </div>
                          ) : (
                            <p className="text-[13px] text-ink-2">
                              {c.forwardingTo ? <>{tr('Forwarding to')}{' '}<strong className="text-ink">{fullName(state.employees.find((x) => x.id === c.forwardingTo))}</strong> · {c.autoReply ? tr('auto-reply on') : tr('auto-reply off')}</> : c.completedAt ? tr('No forwarding configured') : tr('Waiting for IT or the manager to configure forwarding.')}
                            </p>
                          )}
                        </div>
                      )}

                      {i === 3 && st !== 'upcoming' && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                              <BellRing className="size-4" aria-hidden />
                            </span>
                            <p className="text-[13px] text-ink-2">
                              {c.remindersSentAt ? (
                                <>{tr('Reminders sent to IT and the manager on')}{' '}<strong className="text-ink">{fmtDateTime(c.remindersSentAt)}</strong>.</>
                              ) : (
                                <>{tr('Scheduled automatically for')}{' '}<strong className="text-ink">{fmtDate(remindOn)}</strong> ({tr('{n} days before closure', { n: state.settings.reminderLeadDays })}).</>
                              )}
                            </p>
                          </div>
                          {!c.remindersSentAt && (isIT || isAdmin) && (
                            <Button size="sm" variant="outline" icon={Send} onClick={async () => { if (await actions.sendRemindersNow(c.id)) toast({ tone: 'info', title: tr('Reminders sent'), body: tr('IT and the manager were notified in the app.') }) }}>{tr('Send now')}</Button>
                          )}
                        </div>
                      )}

                      {i === 4 && st !== 'upcoming' && (
                        <div className="rounded-xl border border-line p-4">
                          {c.accountClosedAt ? (
                            <p className="text-[13px] text-ink-2">{tr('Accounts recorded as closed on {from}.', { from: fmtDateTime(c.accountClosedAt) })}</p>
                          ) : (
                            <>
                              <p className="mb-3 text-[13px] font-semibold text-ink">{tr('Closure prerequisites')}</p>
                              <ul className="mb-4 flex flex-col gap-2">
                                <Check2 ok={daysFromToday(c.closureDate) <= 0} label={daysFromToday(c.closureDate) <= 0 ? tr('Follow-up period ended on {date}', { date: c.closureDate }) : tr('Follow-up period runs until {date} ({from})', { date: c.closureDate, from: relativeDay(c.closureDate) })} />
                                {state.settings.requireManagerApprovalForClosure && (
                                  <Check2
                                    ok={!!c.managerApprovedAt}
                                    label={c.managerApprovedAt ? tr('Manager approved on {from}', { from: fmtDate(c.managerApprovedAt) }) : tr('Manager approval')}
                                    action={!c.managerApprovedAt && (isManager || isAdmin) ? <Button size="sm" variant="secondary" icon={ThumbsUp} onClick={async () => { if (await actions.approveClosure(c.id)) toast({ tone: 'success', title: tr('Closure approved') }) }}>{tr('Approve closure')}</Button> : undefined}
                                  />
                                )}
                                <Check2
                                  ok={c.equipmentReturned}
                                  label={c.equipmentReturned ? tr('Company equipment returned') : plural(assets.length, 'Equipment return ({n} asset assigned)', 'Equipment return ({n} assets assigned)')}
                                  action={!c.equipmentReturned && isIT ? <Button size="sm" variant="secondary" icon={PackageCheck} onClick={() => setConfirmReturn(true)}>{tr('Confirm return')}</Button> : undefined}
                                />
                                <Check2 ok={!c.access.some((a) => a.decision === 'pending')} label={tr('Access review completed')} />
                              </ul>
                              {isIT ? (
                                <Button variant="destructive" icon={Trash2} disabled={blockers.length > 0 || c.step < 4} onClick={() => setConfirmClose(true)}>{tr('Confirm account closure')}</Button>
                              ) : (
                                <p className="flex items-center gap-1.5 text-[12.5px] text-ink-3"><Lock className="size-3.5" aria-hidden />{' '}{tr('IT confirms the closure once all prerequisites are met.')}</p>
                              )}
                              {isIT && c.step < 4 && <p className="mt-2 text-[12px] text-ink-3">{tr('Available after the reminders step.')}</p>}
                            </>
                          )}
                        </div>
                      )}

                      {i === 5 && c.completedAt && (
                        <div className="rounded-xl border border-success/25 bg-success-soft p-4 text-[13px] text-ink-2">
                          <p className="mb-2 font-semibold text-success">{tr('Process completed on {from}', { from: fmtDate(c.completedAt) })}</p>
                          <ul className="grid gap-1 sm:grid-cols-2">
                            <li>{tr('✓ {n} accesses revoked', { n: c.access.filter((a) => a.decision === 'revoke').length })}</li>
                            <li>{c.forwardingTo ? tr('✓ Mail forwarding recorded: {name}', { name: fullName(state.employees.find((x) => x.id === c.forwardingTo)) }) : tr('No forwarding configured')}</li>
                            <li>{tr('✓ Reminders sent {from}', { from: c.remindersSentAt ? fmtDate(c.remindersSentAt) : '—' })}</li>
                            <li>{tr('✓ Equipment returned')}</li>
                          </ul>
                        </div>
                      )}
                    </motion.div>
                  </div>
                </li>
              )
            })}
          </ol>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={tr('Departure details')} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 px-5 pb-6 sm:px-6">
              <KeyValue label={tr('Reason')}>{tr(c.reason) || '—'}</KeyValue>
              <KeyValue label={tr('Joined')}>{fmtDate(e.startDate)}</KeyValue>
              <KeyValue label={tr('Follow-up period')}>{c.retentionDays}{' '}{tr('days')}</KeyValue>
              <KeyValue label={tr('Reminder')}>{c.remindersSentAt ? tr('Sent') : fmtDate(remindOn)}</KeyValue>
            </dl>
          </Card>
          <RetentionCard offboarding={c} employee={e} />
          <Card>
            <CardHeader title={tr('Assigned people')} />
            <ul className="flex flex-col gap-1 px-3 pb-4">
              {people.map((x) => (
                <li key={x.role} className="flex items-center gap-3 rounded-xl px-3 py-2">
                  <Avatar employee={x.emp} size={34} />
                  <span>
                    <span className="block text-[14px] font-semibold text-ink">{fullName(x.emp)}</span>
                    <span className="block text-[12.5px] text-ink-3">{tr(x.role)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title={tr('Tasks')} subtitle={tr('{from}/{n} completed', { from: tasks.filter((t) => t.status === 'done').length, n: tasks.length })} />
            <ul className="border-t border-line">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} onOpen={(x: Task) => setTaskId(x.id)} showEmployee={false} dense />
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} />
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        tone="destructive"
        title={tr('Confirm account closure?')}
        confirmLabel={tr('Close accounts')}
        body={
          <>{tr('This records the closure of the mailbox and directory account of')}{' '}<strong className="text-ink">{fullName(e)}</strong>{' '}{tr('and completes the offboarding. It cannot be undone from this app. No external mailbox or directory is changed by this app.')}</>
        }
        onConfirm={() => {
          void actions.closeAccount(c.id).then((saved) => saved && toast({ tone: 'success', title: tr('Offboarding completed'), body: tr('The accounts of {name} are recorded as closed.', { name: fullName(e) }) }))
        }}
      />
      <ConfirmDialog
        open={confirmReturn}
        onClose={() => setConfirmReturn(false)}
        title={tr('Confirm equipment return?')}
        confirmLabel={tr('Confirm return')}
        body={
          assets.length ? (
            <>{tr('The following assets go back to stock as available:')}<ul className="mt-2 list-disc pl-5">
                {assets.map((a) => (
                  <li key={a.id}>
                    {a.assetId} · {a.name}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            tr('No asset is currently assigned to this employee.')
          )
        }
        onConfirm={() => {
          void actions.confirmEquipmentReturned(c.id).then((saved) => saved && toast({ tone: 'success', title: tr('Equipment returned'), body: tr('Assets are back in the inventory.') }))
        }}
      />
    </div>
  )
}

function Check2({ ok, label, action }: { ok: boolean; label: string; action?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className={cn('flex items-center gap-2 text-[13px]', ok ? 'text-ink' : 'text-ink-2')}>
        {ok ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <CircleAlert className="size-4 text-warning" aria-hidden />}
        <span className="sr-only">{ok ? tr('Done:') : tr('Pending:')}</span>
        {label}
      </span>
      {action}
    </li>
  )
}
