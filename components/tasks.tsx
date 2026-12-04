import { tr } from '../lib/i18n/t'
import { useState } from 'react'
import { Link } from '../lib/router'
import { motion } from 'framer-motion'
import { Bot, CalendarClock, Check, CheckCircle2, MessageSquare, RotateCcw, Send, ThumbsDown, ThumbsUp, UserCog } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { cn, fmtDate, fmtDateTime, fullName, relativeDay, timeAgo } from '../lib/utils'
import { can, isOverdue, ONBOARDING_STAGES, teamForRole } from '../lib/workflow'
import { PriorityBadge, TaskStatusBadge } from './status'
import { Avatar, Badge, Button, ConfirmDialog, Drawer, Field, KeyValue, Select, Textarea, useToast } from './ui'

export function useTaskPermissions() {
  const { role, me, state } = useStore()
  const paused = (t: Task) => !!state.onboarding.find((c) => c.id === t.caseId)?.pausedAt
  return {
    paused,
    canComplete: (t: Task) => !t.system && !paused(t) && t.status !== 'pending_approval' && (role === 'admin' || t.assigneeId === me.id || teamForRole(role) === t.team),
    // nobody approves their own request
    canDecide: (t: Task) => !paused(t) && t.status === 'pending_approval' && t.submittedBy !== me.id && (role === 'admin' || (can(role, 'approve') && (t.approverId === me.id || !t.approverId))),
  }
}

export function TaskCheck({ task, onOpen }: { task: Task; onOpen?: () => void }) {
  const { actions } = useStore()
  const toast = useToast()
  const { canComplete, paused } = useTaskPermissions()
  const done = task.status === 'done'
  const disabled = !canComplete(task) && !done
  const reason = task.system ? tr('Completed automatically by the workflow') : paused(task) ? tr('This onboarding is paused.') : task.status === 'pending_approval' ? tr('Waiting for approval') : disabled ? tr('Not assigned to your team') : undefined

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={tr(done ? 'Reopen task: {task}' : 'Complete task: {task}', { task: task.title })}
      title={reason}
      disabled={disabled || (done && (!!task.system || !canComplete(task)))}
      onClick={(e) => {
        e.stopPropagation()
        void actions.setTaskStatus(task.id, done ? 'todo' : 'done').then((saved) => {
          if (!saved) return
          if (done) toast({ tone: 'info', title: tr('Task reopened'), body: tr(task.title) })
          else toast(task.requiresApproval ? { tone: 'warning', title: tr('Submitted for approval'), body: tr('{task} — the manager has been notified.', { task: task.title }) } : { tone: 'success', title: tr('Task completed'), body: tr(task.title) })
        })
        onOpen?.()
      }}
      className={cn(
        'flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-[1.5px] transition-[background-color,border-color,transform] duration-150 active:scale-90 disabled:cursor-not-allowed',
        done ? 'border-success bg-success text-white dark:text-[#0e1418]' : task.status === 'pending_approval' ? 'border-warning border-dashed bg-warning-soft' : 'border-line-strong bg-surface hover:border-brand',
        disabled && !done && 'opacity-50',
      )}
    >
      {done && (
        <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
          <Check className="size-3.5" strokeWidth={3.2} aria-hidden />
        </motion.span>
      )}
    </button>
  )
}

export function TaskRow({ task, onOpen, showEmployee = true, dense }: { task: Task; onOpen: (t: Task) => void; showEmployee?: boolean; dense?: boolean }) {
  const { state } = useStore()
  const assignee = state.employees.find((e) => e.id === task.assigneeId)
  const subject = state.employees.find((e) => e.id === task.employeeId)
  const overdue = isOverdue(task)
  const done = task.status === 'done'
  return (
    <li
      className={cn('group flex cursor-pointer items-center gap-3 border-b border-line/70 transition-colors last:border-0 hover:bg-surface-2', dense ? 'px-4 py-2.5' : 'px-5 py-3.5 sm:px-6')}
      onClick={() => onOpen(task)}
    >
      <TaskCheck task={task} />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(task) }} className={cn('block max-w-full truncate text-left text-[14px] font-semibold', done ? 'text-ink-3 line-through decoration-ink-3/60' : 'text-ink')}>
          {tr(task.title)}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <Avatar employee={assignee} size={18} />
            {fullName(assignee)}
          </span>
          {showEmployee && subject && <span className="text-ink-3">{tr('for {name}', { name: fullName(subject) })}</span>}
          <span className={cn('inline-flex items-center gap-1', overdue ? 'font-semibold text-danger' : 'text-ink-3')}>
            <CalendarClock className="size-3.5" aria-hidden />
            <span className="sr-only">{tr('Deadline:')}</span>
            {relativeDay(task.dueDate)}
          </span>
          {task.system && (
            <span className="inline-flex items-center gap-1 text-ink-3">
              <Bot className="size-3.5" aria-hidden />{' '}{tr('Automated')}</span>
          )}
          {task.comments.length > 0 && (
            <span className="inline-flex items-center gap-1 text-ink-3">
              <MessageSquare className="size-3.5" aria-hidden /> {task.comments.length}
            </span>
          )}
        </div>
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <PriorityBadge priority={task.priority} />
        <TaskStatusBadge status={task.status} overdue={overdue} />
      </div>
      <div className="sm:hidden">
        <TaskStatusBadge status={task.status} overdue={overdue} />
      </div>
    </li>
  )
}

export function TaskDrawer({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { state, actions, me } = useStore()
  const toast = useToast()
  const { canComplete, canDecide } = useTaskPermissions()
  const task = state.tasks.find((t) => t.id === taskId)
  const [comment, setComment] = useState('')
  const [reassignOpen, setReassignOpen] = useState(false)
  const [assignee, setAssignee] = useState('')
  const [decision, setDecision] = useState<null | 'approve' | 'reject'>(null)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState('')

  if (!task) return <Drawer open={false} onClose={onClose} title="">{null}</Drawer>
  const subject = state.employees.find((e) => e.id === task.employeeId)
  const assigneeEmp = state.employees.find((e) => e.id === task.assigneeId)
  const overdue = isOverdue(task)
  const teamRole = task.team === 'HR' ? 'hr' : task.team === 'IT' ? 'it' : 'manager'
  const teamPeople = state.employees.filter((e) => e.staff === teamRole || e.staff === 'admin')

  const caseLink = task.caseId ? `/${task.caseType}/${task.caseId}` : undefined

  return (
    <>
      <Drawer
        open={!!taskId}
        onClose={onClose}
        title={tr(task.title)}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={task.status} overdue={overdue} />
            <PriorityBadge priority={task.priority} />
            {task.stage !== undefined && <Badge tone="accent">{tr('Stage {n}', { n: ONBOARDING_STAGES[task.stage].number })} · {tr(ONBOARDING_STAGES[task.stage].title)}</Badge>}
          </span>
        }
        footer={
          <>
            {canDecide(task) && (
              <>
                <Button variant="outline" icon={ThumbsDown} onClick={() => { setDecision('reject'); setNote(''); setNoteError('') }}>{tr('Reject')}</Button>
                <Button icon={ThumbsUp} onClick={() => { setDecision('approve'); setNote(''); setNoteError('') }}>{tr('Approve')}</Button>
              </>
            )}
            {canComplete(task) && task.status !== 'done' && (
              <>
                {task.status === 'todo' && (
                  <Button variant="outline" onClick={async () => { if (await actions.setTaskStatus(task.id, 'in_progress')) toast({ tone: 'info', title: tr('Task started') }) }}>{tr('Start')}</Button>
                )}
                <Button
                  icon={task.requiresApproval ? Send : CheckCircle2}
                  onClick={async () => {
                    if (!(await actions.setTaskStatus(task.id, 'done'))) return
                    toast(task.requiresApproval ? { tone: 'warning', title: tr('Submitted for approval'), body: tr('The approver has been notified.') } : { tone: 'success', title: tr('Task completed'), body: tr(task.title) })
                  }}
                >
                  {task.requiresApproval ? tr('Submit for approval') : tr('Mark complete')}
                </Button>
              </>
            )}
            {task.status === 'done' && canComplete(task) && (
              <Button variant="outline" icon={RotateCcw} onClick={() => actions.setTaskStatus(task.id, 'todo')}>{tr('Reopen')}</Button>
            )}
          </>
        }
      >
        <p className="text-[14px] leading-relaxed text-ink-2">{tr(task.description)}</p>
        {task.system && (
          <div className="mt-4 flex gap-2.5 rounded-xl border border-info/25 bg-info-soft px-3.5 py-3 text-[13px] text-info">
            <Bot className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{tr('This step is driven by the workflow. It completes automatically when {event}.', { event: task.system === 'equipment' ? 'every equipment request is assigned' : 'IT confirms account creation in the onboarding file' })}</span>
          </div>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
          <KeyValue label={tr('Employee')}>{subject ? <Link className="text-brand hover:underline" to={`/employees/${subject.id}`}>{fullName(subject)}</Link> : '—'}</KeyValue>
          <KeyValue label={tr('Department')}>{task.team === 'Manager' ? tr('Line management') : tr(task.team)}</KeyValue>
          <KeyValue label={tr('Responsible')}>
            <span className="inline-flex items-center gap-2">
              <Avatar employee={assigneeEmp} size={20} /> {fullName(assigneeEmp)}
            </span>
          </KeyValue>
          <KeyValue label={tr('Deadline')}>
            <span className={overdue ? 'text-danger' : ''}>{fmtDate(task.dueDate)}</span>
          </KeyValue>
          {task.requiresApproval && <KeyValue label={tr('Approver')}>{fullName(state.employees.find((e) => e.id === task.approverId))}</KeyValue>}
          {caseLink && (
            <KeyValue label={tr('Workflow')}>
              <Link to={caseLink} className="text-brand hover:underline">
                {tr(task.caseType === 'offboarding' ? 'Open offboarding file' : 'Open onboarding file')}
              </Link>
            </KeyValue>
          )}
        </dl>

        {(canComplete(task) || canDecide(task)) && task.status !== 'done' && (
          <div className="mt-5">
            {!reassignOpen ? (
              <Button variant="ghost" size="sm" icon={UserCog} onClick={() => { setReassignOpen(true); setAssignee(task.assigneeId) }}>{tr('Reassign')}</Button>
            ) : (
              <div className="flex flex-col gap-2 rounded-xl border border-line p-3 sm:flex-row sm:items-end">
                <Field label={tr('Reassign to')} className="flex-1" htmlFor="reassign">
                  <Select id="reassign" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    {teamPeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {fullName(p)} — {tr(p.title)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setReassignOpen(false)}>{tr('Cancel')}</Button>
                  <Button
                    disabled={assignee === task.assigneeId}
                    onClick={async () => {
                      if (!(await actions.reassignTask(task.id, assignee))) return
                      setReassignOpen(false)
                      toast({ tone: 'success', title: tr('Task reassigned'), body: tr('Now assigned to {name}', { name: fullName(state.employees.find((e) => e.id === assignee)) }) })
                    }}
                  >{tr('Reassign')}</Button>
                </div>
              </div>
            )}
          </div>
        )}

        <h3 className="mt-8 mb-3 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Comments')}</h3>
        {task.comments.length === 0 && <p className="text-[13.5px] text-ink-3">{tr('No comments yet.')}</p>}
        <ul className="flex flex-col gap-3">
          {task.comments.map((c) => {
            const a = state.employees.find((e) => e.id === c.authorId)
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar employee={a} size={28} />
                <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm bg-surface-2 px-3.5 py-2.5">
                  <p className="text-[12.5px]">
                    <span className="font-semibold text-ink">{fullName(a)}</span> <span className="text-ink-3">· {timeAgo(c.at)}</span>
                  </p>
                  <p className="mt-0.5 text-[13.5px] text-ink">{c.text}</p>
                </div>
              </li>
            )
          })}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!comment.trim()) return
            void actions.addComment(task.id, comment.trim()).then((saved) => saved && setComment(''))
          }}
        >
          <Avatar employee={me} size={28} className="mt-1.5" />
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            aria-label={tr('Add a comment')}
            placeholder={tr('Add a comment…')}
            className="h-10 flex-1 rounded-[10px] border border-input bg-surface px-3 text-[14px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-[var(--ring)]/25"
          />
          <Button type="submit" variant="secondary" icon={Send} disabled={!comment.trim()} aria-label={tr('Post comment')}>
            <span className="hidden sm:inline">{tr('Post')}</span>
          </Button>
        </form>

        <h3 className="mt-8 mb-3 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Task history')}</h3>
        <ol className="relative ml-2 border-l border-line">
          {[...task.history].reverse().map((h, i) => {
            const a = state.employees.find((e) => e.id === h.actorId)
            return (
              <li key={i} className="relative pb-4 pl-5 last:pb-0">
                <span className="absolute top-1.5 -left-[5px] size-2.5 rounded-full border-2 border-surface bg-brand" aria-hidden />
                <p className="text-[13.5px] text-ink">{tr(h.text, h.vars)}</p>
                <p className="text-[12px] text-ink-3">
                  {h.actorId === 'system' ? tr('System') : fullName(a)} · {fmtDateTime(h.at)}
                </p>
              </li>
            )
          })}
        </ol>
      </Drawer>

      <ConfirmDialog
        open={decision !== null}
        onClose={() => setDecision(null)}
        title={decision === 'approve' ? tr('Approve request?') : tr('Reject request?')}
        tone={decision === 'approve' ? 'primary' : 'destructive'}
        confirmLabel={decision === 'approve' ? tr('Approve') : tr('Reject')}
        body={
          <>
            {decision === 'approve' ? tr('You approve') : tr('You reject')} <strong className="text-ink">{tr(task.title)}</strong>
            {subject ? ` ${tr('for {name}', { name: fullName(subject) })}` : ''}. {tr('The responsible person will be notified.')}
          </>
        }
        onConfirm={() => {
          if (decision === 'reject' && !note.trim()) {
            setNoteError(tr('Please give a reason for the rejection.'))
            setTimeout(() => setDecision('reject'), 0)
            return
          }
          const approve = decision === 'approve'
          void actions.decideTask(task.id, approve, note.trim()).then((saved) => saved && toast(decision === 'approve' ? { tone: 'success', title: tr('Request approved') } : { tone: 'danger', title: tr('Request rejected'), body: tr('Sent back to the responsible person.') }))
        }}
      >
        <Field label={decision === 'reject' ? tr('Reason (required)') : tr('Note (optional)')} className="mt-4" error={noteError} htmlFor="decision-note">
          <Textarea id="decision-note" value={note} invalid={!!noteError} onChange={(e) => { setNote(e.target.value); setNoteError('') }} placeholder={decision === 'reject' ? tr('Explain what needs to change') : tr('Add context for the team')} />
        </Field>
      </ConfirmDialog>
    </>
  )
}
