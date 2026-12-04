import { tr } from '../../lib/i18n/t'
import { useMemo, useState } from 'react'
import { dtf } from '../../lib/i18n/lang'
import { Link } from '../../lib/router'
import { Bot, Download, History, KeyRound, Laptop, ListChecks, Lock, Settings, User, UserMinus, UserPlus, type LucideIcon } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Activity } from '../../lib/types'
import { cn, fmtDate, fmtDateTime, fullName, parseISO } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { Avatar, Button, Card, EmptyState, PageHeader, SearchInput, Segmented } from '../../components/ui'
import { Pagination, usePaged } from '../../components/table'

const KIND: Record<Activity['kind'], { label: string; icon: LucideIcon; tone: string }> = {
  onboarding: { label: 'Onboarding', icon: UserPlus, tone: 'bg-info-soft text-info' },
  offboarding: { label: 'Offboarding', icon: UserMinus, tone: 'bg-danger-soft text-danger' },
  equipment: { label: 'Equipment', icon: Laptop, tone: 'bg-accent-soft text-accent' },
  task: { label: 'Tasks', icon: ListChecks, tone: 'bg-surface-3 text-ink-2' },
  employee: { label: 'Employees', icon: User, tone: 'bg-brand-soft text-brand' },
  settings: { label: 'Settings', icon: Settings, tone: 'bg-surface-3 text-ink-2' },
  account: { label: 'Accounts', icon: KeyRound, tone: 'bg-brand-soft text-brand' },
}

/** Quoted CSV cell; a leading formula character is neutralised for spreadsheet apps. */
function csvCell(v: unknown) {
  const s = String(v)
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`
}

export function HistoryPage() {
  const { state, role } = useStore()
  const [kind, setKind] = useState<'all' | Activity['kind']>('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)

  const rows = useMemo(
    () =>
      state.activity
        .filter((a) => kind === 'all' || a.kind === kind)
        .filter((a) => {
          const n = q.trim().toLowerCase()
          if (!n) return true
          const actor = a.actorId === 'system' ? 'system' : fullName(state.employees.find((e) => e.id === a.actorId))
          return [actor, tr(a.action, a.vars), tr(a.target, a.vars)].some((x) => x.toLowerCase().includes(n))
        }),
    [state, kind, q],
  )
  const paged = usePaged(rows, page, 15)

  if (role === 'manager') {
    return (
      <Card className="mx-auto mt-6 max-w-lg">
        <EmptyState icon={Lock} title={tr('Audit log restricted')} body={tr('The activity history is available to HR, IT and System Administrators.')} />
      </Card>
    )
  }

  const exportCsv = () => {
    const lines = [[tr('Date'), tr('Actor'), tr('Action'), tr('Target'), tr('Category')].join(',')]
    for (const a of rows) {
      const actor = a.actorId === 'system' ? tr('System') : fullName(state.employees.find((e) => e.id === a.actorId))
      lines.push([a.at, actor, tr(a.action, a.vars), tr(a.target, a.vars), tr(KIND[a.kind].label)].map(csvCell).join(','))
    }
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `lifecycle-audit-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // group by day
  const groups: { day: string; items: Activity[] }[] = []
  for (const a of paged.rows) {
    const day = a.at.slice(0, 10)
    const g = groups.find((x) => x.day === day)
    if (g) g.items.push(a)
    else groups.push({ day, items: [a] })
  }

  return (
    <>
      <PageHeader
        eyebrow={tr('Audit')}
        title={tr('Activity History')}
        subtitle={tr('A complete, chronological record of every action taken in the lifecycle workflows.')}
        actions={can(role, 'audit.view') ? <Button variant="outline" icon={Download} onClick={exportCsv}>{tr('Export CSV')}</Button> : undefined}
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label={tr('Filter by category')}
            value={kind}
            onChange={(v) => { setKind(v); setPage(1) }}
            options={[{ value: 'all' as const, label: tr('All'), count: state.activity.length }, ...(Object.keys(KIND) as Activity['kind'][]).map((k) => ({ value: k, label: tr(KIND[k].label) }))]}
          />
          <SearchInput label={tr('Search activity')} value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={tr('Search person or action')} className="lg:w-64" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={History} title={tr('No activity found')} />
        ) : (
          <>
            {groups.map((g) => (
              <section key={g.day} aria-label={fmtDate(g.day)}>
                <h2 className="sticky top-[72px] z-10 border-b border-line bg-surface-2/95 px-6 py-2 text-[12px] font-semibold tracking-wide text-ink-3 uppercase backdrop-blur">
                  {dtf({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(parseISO(g.day))}
                </h2>
                <ul>
                  {g.items.map((a) => {
                    const k = KIND[a.kind]
                    const Icon = k.icon
                    const actor = state.employees.find((e) => e.id === a.actorId)
                    return (
                      <li key={a.id} className="flex items-center gap-4 border-b border-line/60 px-5 py-3 last:border-0 sm:px-6">
                        <span className="relative">
                          {a.actorId === 'system' ? (
                            <span className="flex size-9 items-center justify-center rounded-full bg-surface-3 text-ink-2">
                              <Bot className="size-4" aria-hidden />
                            </span>
                          ) : (
                            <Avatar employee={actor} size={36} />
                          )}
                          <span className={cn('absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full ring-2 ring-surface', k.tone)}>
                            <Icon className="size-3" aria-hidden />
                          </span>
                        </span>
                        <p className="min-w-0 flex-1 text-[14px] text-ink-2">
                          <span className="font-semibold text-ink">{a.actorId === 'system' ? tr('System automation') : fullName(actor)}</span> {tr(a.action, a.vars)}{' '}
                          {a.link ? (
                            <Link to={a.link} className="font-semibold text-brand hover:underline">
                              {tr(a.target, a.vars)}
                            </Link>
                          ) : (
                            <span className="font-semibold text-ink">{tr(a.target, a.vars)}</span>
                          )}
                        </p>
                        <time dateTime={a.at} className="shrink-0 text-[12.5px] text-ink-3 tabular" title={fmtDateTime(a.at)}>
                          {dtf({ hour: '2-digit', minute: '2-digit' }).format(new Date(a.at))}
                        </time>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
            <Pagination page={paged.page} pages={paged.pages} total={rows.length} pageSize={15} onPage={setPage} noun="events" />
          </>
        )}
      </Card>
    </>
  )
}
