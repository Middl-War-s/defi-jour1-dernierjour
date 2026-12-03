import { tr } from '../../lib/i18n/t'
import { useState } from 'react'
import { Link, useSearchParams } from '../../lib/router'
import { ArrowRight, ClipboardCheck, ListChecks, MailX, ShoppingCart, ThumbsUp } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Priority, Task } from '../../lib/types'
import { currency, fullName } from '../../lib/utils'
import { approvalsFor } from '../../lib/selectors'
import { isOverdue, teamForRole } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, PageHeader, SearchInput, Segmented, Select, useToast } from '../../components/ui'
import { TaskDrawer, TaskRow } from '../../components/tasks'
import { Pagination, usePaged } from '../../components/table'
import { RequestDialog } from '../equipment/RequestDialog'

type View = 'mine' | 'team' | 'approval' | 'completed' | 'overdue'

export function TasksPage() {
  const { state, role, me, actions } = useStore()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) || 'mine'
  const [q, setQ] = useState('')
  const [team, setTeam] = useState('all')
  const [prio, setPrio] = useState<'all' | Priority>('all')
  const [page, setPage] = useState(1)
  const [taskId, setTaskId] = useState<string | null>(null)
  const [reqId, setReqId] = useState<string | null>(null)
  const [closureId, setClosureId] = useState<string | null>(null)

  const myTeam = teamForRole(role)
  const approvals = approvalsFor(state, role, me.id)
  const isApprover = role === 'manager' || role === 'admin'
  const awaiting = isApprover ? approvals.tasks : state.tasks.filter((t) => t.status === 'pending_approval' && (t.assigneeId === me.id || t.team === myTeam))

  const sets: Record<View, Task[]> = {
    mine: state.tasks.filter((t) => t.assigneeId === me.id && t.status !== 'done'),
    team: state.tasks.filter((t) => (myTeam ? t.team === myTeam : true) && t.status !== 'done'),
    approval: awaiting,
    completed: state.tasks.filter((t) => t.status === 'done' && (myTeam ? t.team === myTeam || t.assigneeId === me.id : true)),
    overdue: state.tasks.filter((t) => isOverdue(t) && (myTeam ? t.team === myTeam || t.assigneeId === me.id : true)),
  }
  const setView = (v: View) => {
    setParams({ view: v })
    setPage(1)
  }

  const filtered = sets[view]
    .filter((t) => team === 'all' || t.team === team)
    .filter((t) => prio === 'all' || t.priority === prio)
    .filter((t) => {
      const n = q.trim().toLowerCase()
      if (!n) return true
      const subj = fullName(state.employees.find((e) => e.id === t.employeeId))
      return [t.title, tr(t.title), t.description, tr(t.description), subj].some((x) => x.toLowerCase().includes(n))
    })
    .sort((a, b) => (view === 'completed' ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate)))
  const paged = usePaged(filtered, page, 10)

  const closure = state.offboarding.find((c) => c.id === closureId)

  return (
    <>
      <PageHeader
        eyebrow={tr('Work queue')}
        title={tr('Tasks & Approvals')}
        subtitle={tr('Every action of the lifecycle in one place — complete, reassign, comment, approve or reject.')}
      />

      <Segmented
        className="mb-5"
        label={tr('Task views')}
        value={view}
        onChange={setView}
        options={[
          { value: 'mine', label: tr('My tasks'), count: sets.mine.length },
          { value: 'team', label: myTeam ? tr('{team} team', { team: myTeam === 'Manager' ? 'Managers' : myTeam }) : tr('All open'), count: sets.team.length },
          { value: 'approval', label: tr('Pending approval'), count: isApprover ? approvals.total : sets.approval.length },
          { value: 'overdue', label: tr('Overdue'), count: sets.overdue.length },
          { value: 'completed', label: tr('Completed'), count: sets.completed.length },
        ]}
      />

      {view === 'approval' && isApprover && (approvals.purchases.length > 0 || approvals.closures.length > 0) && (
        <Card className="mb-6">
          <CardHeader title={tr('Requests awaiting your decision')} subtitle={tr('Purchase requests and mailbox closures')} />
          <ul className="border-t border-line">
            {approvals.purchases.map((r) => {
              const e = state.employees.find((x) => x.id === r.employeeId)
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setReqId(r.id)} className="flex w-full flex-wrap items-center gap-3 border-b border-line/70 px-5 py-3.5 text-left hover:bg-surface-2 sm:px-6">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-warning-soft text-warning">
                      <ShoppingCart className="size-[18px]" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-ink">
                        {`${tr('Purchase')} ${r.purchase?.reference} · ${tr(r.spec)}`}
                      </span>
                      <span className="block text-[12.5px] text-ink-3">
                        {tr('For {name} · {from} · needed by {date}', { name: fullName(e), from: currency.format(r.purchase?.estimatedCost ?? 0), date: r.neededBy })}
                      </span>
                    </span>
                    <Badge tone="warning">{tr('Onboarding on hold')}</Badge>
                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand">{tr('Review')}{' '}<ArrowRight className="size-3.5" aria-hidden />
                    </span>
                  </button>
                </li>
              )
            })}
            {approvals.closures.map((c) => {
              const e = state.employees.find((x) => x.id === c.employeeId)
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 border-b border-line/70 px-5 py-3.5 last:border-0 sm:px-6">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <MailX className="size-[18px]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link to={`/offboarding/${c.id}`} className="block text-[14px] font-semibold text-ink hover:text-brand">
                      {tr('Mailbox closure · {name}', { name: fullName(e) })}
                    </Link>
                    <span className="block text-[12.5px] text-ink-3">{tr('Planned {date} · follow-up {n} days', { date: c.closureDate, n: c.retentionDays })}</span>
                  </span>
                  <Button size="sm" icon={ThumbsUp} onClick={() => setClosureId(c.id)}>{tr('Approve closure')}</Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:p-5">
          <SearchInput label={tr('Search tasks')} value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={tr('Search task or employee')} className="sm:w-72" />
          <Select aria-label={tr('Filter by department')} value={team} onChange={(e) => { setTeam(e.target.value); setPage(1) }} className="sm:w-44">
            <option value="all">{tr('All departments')}</option>
            <option value="HR">{tr('HR')}</option>
            <option value="IT">{tr('IT')}</option>
            <option value="Manager">{tr('Managers')}</option>
          </Select>
          <Select aria-label={tr('Filter by priority')} value={prio} onChange={(e) => { setPrio(e.target.value as 'all' | Priority); setPage(1) }} className="sm:w-40">
            <option value="all">{tr('All priorities')}</option>
            <option value="urgent">{tr('Urgent')}</option>
            <option value="high">{tr('High')}</option>
            <option value="medium">{tr('Medium')}</option>
            <option value="low">{tr('Low')}</option>
          </Select>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={view === 'approval' ? ClipboardCheck : ListChecks}
            title={view === 'overdue' ? tr('Nothing overdue') : view === 'approval' ? tr('No tasks waiting for approval') : tr('No tasks here')}
            body={view === 'mine' ? (role === 'admin' ? tr('Nothing is assigned to you personally. Open “All open” to act on any task.') : tr('You are all caught up.')) : tr('Try another view or filter.')}
          />
        ) : (
          <>
            <ul>
              {paged.rows.map((t) => (
                <TaskRow key={t.id} task={t} onOpen={(x) => setTaskId(x.id)} />
              ))}
            </ul>
            <Pagination page={paged.page} pages={paged.pages} total={filtered.length} pageSize={10} onPage={setPage} noun="tasks" />
          </>
        )}
      </Card>

      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} />
      <RequestDialog requestId={reqId} onClose={() => setReqId(null)} />
      <ConfirmDialog
        open={!!closure}
        onClose={() => setClosureId(null)}
        title={tr('Approve mailbox closure?')}
        confirmLabel={tr('Approve')}
        body={
          closure && (
            <span className="flex items-start gap-3">
              <Avatar employee={state.employees.find((x) => x.id === closure.employeeId)} size={32} />
              <span>{tr('IT may close the mailbox of')}{' '}<strong className="text-ink">{fullName(state.employees.find((x) => x.id === closure.employeeId))}</strong>{' '}{tr('after the follow-up period ending {date}.', { date: closure.closureDate })}
              </span>
            </span>
          )
        }
        onConfirm={() => {
          if (!closure) return
          void actions.approveClosure(closure.id).then((saved) => saved && toast({ tone: 'success', title: tr('Closure approved'), body: tr('IT can now confirm the closure.') }))
        }}
      />
    </>
  )
}
