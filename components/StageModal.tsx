import { tr } from '../lib/i18n/t'
import { Link } from '../lib/router'
import { ArrowRight, Users } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Task } from '../lib/types'
import { fullName } from '../lib/utils'
import { ONBOARDING_STAGES, onboardingProgress } from '../lib/workflow'
import { TaskRow } from './tasks'
import { Avatar, Badge, Button, EmptyState, Modal, Progress } from './ui'

/** Stage detail. With a caseId it shows that employee's tasks; without, the stage across all active onboardings. */
export function StageModal({ stage, caseId, onClose, onOpenTask }: { stage: number | null; caseId?: string; onClose: () => void; onOpenTask: (t: Task) => void }) {
  const { state } = useStore()
  if (stage === null) return <Modal open={false} onClose={onClose} title="" />
  const def = ONBOARDING_STAGES[stage]
  const tasks = caseId ? state.tasks.filter((t) => t.caseId === caseId && t.stage === stage) : []
  const active = state.onboarding.filter((c) => !c.completedAt)
  const inStage = active
    .map((c) => ({ c, p: onboardingProgress(state, c.id), e: state.employees.find((e) => e.id === c.employeeId) }))
    .filter((x) => x.p.currentStage === stage)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${def.number} — ${tr(def.title)}`}
      description={
        <span>
          <span className="font-semibold text-accent">{tr(def.window)}</span> · {tr(def.summary)}
        </span>
      }
      footer={<Button variant="outline" onClick={onClose}>{tr('Close')}</Button>}
    >
      {caseId ? (
        <ul className="-mx-6 border-y border-line">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} onOpen={onOpenTask} showEmployee={false} dense />
          ))}
        </ul>
      ) : (
        <>
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Stage checklist')}</h3>
          <ul className="mb-6 grid gap-2 sm:grid-cols-2">
            {def.tasks.map((t) => (
              <li key={tr(t.title)} className="rounded-xl border border-line px-3.5 py-3">
                <p className="text-[13.5px] font-semibold text-ink">{tr(t.title)}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-2">{tr(t.description)}</p>
                <div className="mt-2 flex gap-1.5">
                  <Badge tone="brand">{t.team === 'Manager' ? tr('Manager') : t.team}</Badge>
                  {t.requiresApproval && <Badge tone="warning">{tr('Approval')}</Badge>}
                  {t.system && <Badge tone="info">{tr('Automated')}</Badge>}
                </div>
              </li>
            ))}
          </ul>
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Employees currently in this stage')}</h3>
          {inStage.length === 0 ? (
            <EmptyState compact icon={Users} title={tr('Nobody in this stage right now')} body={tr('Employees appear here when this is their current onboarding stage.')} />
          ) : (
            <ul className="flex flex-col gap-2">
              {inStage.map(({ c, p, e }) => (
                <li key={c.id}>
                  <Link to={`/onboarding/${c.id}`} onClick={onClose} className="group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition-colors hover:bg-surface-2">
                    <Avatar employee={e} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink">{fullName(e)}</p>
                      <p className="truncate text-[12.5px] text-ink-2">{e?.title}</p>
                    </div>
                    <div className="w-28">
                      <p className="mb-1 text-right text-[12px] font-semibold text-ink tabular">{p.stages[stage].pct}%</p>
                      <Progress value={p.stages[stage].pct} size="sm" label={tr('{name} stage progress', { name: fullName(e) })} />
                    </div>
                    <ArrowRight className="size-4 text-ink-3 group-hover:text-brand" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  )
}
