import { tr } from '../../lib/i18n/t'
import { useMemo, useState, type ReactNode } from 'react'
import { dtf } from '../../lib/i18n/lang'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { AlertTriangle, CheckCircle2, Clock, Inbox, Table2, BarChart3, ChartNoAxesColumn } from 'lucide-react'
import { useStore } from '../../lib/store'
import { isOverdue } from '../../lib/workflow'
import { daysBetween, pct, todayISO } from '../../lib/utils'
import { Card, EmptyState, PageHeader, StatCard } from '../../components/ui'
import { cn } from '../../lib/utils'

function ChartTooltip({ active, payload, label, unit = '' }: Partial<TooltipContentProps<number, string>> & { unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-pop">
      <p className="mb-1 text-[12px] font-semibold text-ink-3">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-[13px] text-ink">
          <span className="size-2.5 rounded-full" style={{ background: p.color }} aria-hidden />
          <span className="text-ink-2">{tr(String(p.name))}</span>
          <span className="ml-auto pl-3 font-semibold tabular">
            {p.value}
            {unit && tr(unit)}
          </span>
        </p>
      ))}
    </div>
  )
}

function ChartCard({ title, subtitle, children, table, legend, className, empty }: { title: string; subtitle: string; children: ReactNode; table: { head: string[]; rows: (string | number)[][] }; legend?: { label: string; color: string }[]; className?: string; empty?: boolean }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <Card className={cn('flex flex-col', className)}>
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-[12.5px] text-ink-3">{subtitle}</p>
        </div>
        {!empty && <button
          type="button"
          onClick={() => setAsTable((t) => !t)}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold text-ink-2 hover:bg-surface-3"
          aria-pressed={asTable}
        >
          {asTable ? <BarChart3 className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
          {asTable ? tr('Chart') : tr('Table')}
        </button>}
      </div>
      {legend && !asTable && !empty && (
        <ul className="flex flex-wrap gap-4 px-5 pt-3 sm:px-6" aria-label={tr('Legend')}>
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2">
              <span className="size-2.5 rounded-sm" style={{ background: l.color }} aria-hidden />
              {l.label}
            </li>
          ))}
        </ul>
      )}
      <div className="flex-1 px-3 pt-3 pb-4 sm:px-4">
        {empty ? (
          <EmptyState compact icon={ChartNoAxesColumn} title={tr('No data yet')} body={tr('This chart fills in as files are processed in the app.')} />
        ) : asTable ? (
          <div className="overflow-x-auto px-2">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  {table.head.map((h, i) => (
                    <th key={h} scope="col" className={cn('py-2 font-semibold text-ink-3', i ? 'text-right' : 'text-left')}>
                      {tr(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-b border-line/60 last:border-0">
                    {r.map((c, j) => (
                      <td key={j} className={cn('py-1.5 text-ink tabular', j ? 'text-right' : 'text-left')}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-[260px]" role="img" aria-label={tr('{title}. {subtitle}. Use the Table button for the data.', { title, subtitle })}>
            {children}
          </div>
        )}
      </div>
    </Card>
  )
}

const axis = { stroke: 'var(--text-3)', fontSize: 12, tickLine: false, axisLine: false } as const

export function ReportsPage() {
  const { state } = useStore()

  // Everything below is computed from the records the signed-in user can read; nothing is estimated.
  const monthly = useMemo(() => {
    const now = new Date()
    const started = new Map(state.onboarding.map((c) => [c.id, state.employees.find((e) => e.id === c.employeeId)?.startDate ?? '']))
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const finished = state.onboarding.filter((c) => c.completedAt?.startsWith(key) && started.get(c.id))
      const durations = finished.map((c) => Math.max(0, daysBetween(started.get(c.id)!, c.completedAt!.slice(0, 10))))
      return {
        month: dtf({ month: 'short' }).format(d) + (d.getMonth() === 0 || i === 0 ? ` ’${String(d.getFullYear()).slice(2)}` : ''),
        Onboardings: [...started.values()].filter((s) => s.startsWith(key)).length,
        Departures: state.offboarding.filter((c) => c.departureDate.startsWith(key)).length,
        days: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
        completed: durations.length,
        total: durations.reduce((a, b) => a + b, 0),
      }
    })
  }, [state])

  const equipment = useMemo(() => {
    const cats = ['Laptop', 'Monitor', 'Keyboard', 'Headset', 'Phone', 'Docking station', 'Badge'] as const
    const total = (c: string, ...st: string[]) => state.inventory.filter((x) => x.category === c && st.includes(x.status)).reduce((n, x) => n + x.total, 0)
    return cats.map((c) => ({
      category: c === 'Docking station' ? tr('Dock') : tr(c),
      Available: total(c, 'available'),
      Reserved: total(c, 'reserved'),
      Assigned: total(c, 'assigned'),
      Unavailable: total(c, 'unavailable', 'maintenance'),
    }))
  }, [state])

  const pending = [
    { type: tr('Inventory checks'), value: state.equipmentRequests.filter((r) => r.status === 'requested').length },
    { type: tr('Purchase approvals'), value: state.equipmentRequests.filter((r) => r.status === 'waiting_approval').length },
    { type: tr('Deliveries'), value: state.equipmentRequests.filter((r) => r.status === 'purchase_approved').length },
    { type: tr('Task approvals'), value: state.tasks.filter((t) => t.status === 'pending_approval').length },
    { type: tr('Account creations'), value: state.onboarding.filter((c) => c.accountStatus === 'pending').length },
    { type: tr('Account closures'), value: state.offboarding.filter((c) => !c.completedAt && c.step >= 3).length },
  ]

  // Task completion: of tasks due up to today, how many are done
  const teams = (['HR', 'IT', 'Manager'] as const).map((team) => {
    const due = state.tasks.filter((t) => t.team === team && t.dueDate <= todayISO())
    return {
      team: team === 'Manager' ? tr('Managers') : tr(team),
      rate: pct(due.filter((t) => t.status === 'done').length, due.length),
      overdue: state.tasks.filter((t) => t.team === team && isOverdue(t)).length,
    }
  })
  const allDue = state.tasks.filter((t) => t.dueDate <= todayISO())
  const completion = pct(allDue.filter((t) => t.status === 'done').length, allDue.length)
  const overdueTotal = state.tasks.filter(isOverdue).length
  const pendingTotal = pending.reduce((a, p) => a + p.value, 0)
  const doneCount = monthly.reduce((n, m) => n + m.completed, 0)
  const avgDays = doneCount ? Math.round(monthly.reduce((n, m) => n + m.total, 0) / doneCount) : null
  const hasMoves = monthly.some((m) => m.Onboardings || m.Departures)
  const hasInventory = state.inventory.length > 0

  const STATUS_COLORS = { Available: 'var(--success)', Reserved: 'var(--accent-bright)', Assigned: 'var(--chart-1)', Unavailable: 'var(--danger)' }

  return (
    <>
      <PageHeader eyebrow={tr('Insights')} title={tr('Reports & Analytics')} subtitle={tr('Lifecycle performance across onboarding, offboarding, equipment and tasks, computed from the records in the app.')} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={Clock} label={tr('Avg. onboarding completion')} value={avgDays === null ? '—' : tr('{n} d', { n: avgDays })} hint={avgDays === null ? tr('No onboarding completed in the last 12 months') : tr('From start date to completion, last 12 months')} />
        <StatCard icon={CheckCircle2} tone="success" label={tr('Task completion rate')} value={allDue.length ? `${completion}%` : '—'} hint={tr('Of tasks due to date')} />
        <StatCard icon={AlertTriangle} tone="danger" label={tr('Overdue tasks')} value={overdueTotal} hint={tr('Across all teams')} />
        <StatCard icon={Inbox} tone="warning" label={tr('Pending requests')} value={pendingTotal} hint={tr('Equipment, approvals, accounts')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          className="lg:col-span-2"
          title={tr('Monthly onboardings and departures')}
          subtitle={tr('Employees starting vs. last working days, last 12 months')}
          legend={[{ label: tr('Onboardings'), color: 'var(--chart-1)' }, { label: tr('Departures'), color: 'var(--chart-2)' }]}
          table={{ head: ['Month', 'Onboardings', 'Departures'], rows: monthly.map((m) => [m.month, m.Onboardings, m.Departures]) }}
          empty={!hasMoves}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="month" {...axis} />
              <YAxis allowDecimals={false} width={28} {...axis} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }} />
              <Bar dataKey="Onboardings" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Departures" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title={tr('Average onboarding completion time')} subtitle={tr('Days from start date to completion of the onboarding file, by month of completion (lower is better)')} table={{ head: ['Month', 'Days'], rows: monthly.map((m) => [m.month, m.days ?? '—']) }} empty={doneCount === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly} margin={{ top: 8, right: 12 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="month" {...axis} />
              <YAxis width={28} domain={[0, 'dataMax + 5']} {...axis} />
              <Tooltip content={<ChartTooltip unit=" days" />} cursor={{ stroke: 'var(--border-strong)' }} />
              <Line type="monotone" connectNulls dataKey="days" name="Completion time" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={tr('Equipment availability')}
          subtitle={tr('Assets by category and status (live inventory)')}
          legend={Object.entries(STATUS_COLORS).map(([label, color]) => ({ label: tr(label), color }))}
          empty={!hasInventory}
          table={{ head: ['Category', 'Available', 'Reserved', 'Assigned', 'Unavailable'], rows: equipment.map((e) => [e.category, e.Available, e.Reserved, e.Assigned, e.Unavailable]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={equipment} layout="vertical" margin={{ left: 4, right: 12 }} barCategoryGap="30%">
              <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
              <XAxis type="number" allowDecimals={false} {...axis} />
              <YAxis type="category" dataKey="category" width={70} {...axis} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }} />
              {(Object.keys(STATUS_COLORS) as (keyof typeof STATUS_COLORS)[]).map((k, i, arr) => (
                <Bar key={k} dataKey={k} stackId="s" fill={STATUS_COLORS[k]} stroke="var(--surface)" strokeWidth={2} radius={i === arr.length - 1 ? [0, 4, 4, 0] : 0} maxBarSize={16} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title={tr('Pending requests')} subtitle={tr('Open items waiting for an action, by type (live)')} table={{ head: ['Type', 'Pending'], rows: pending.map((p) => [p.type, p.value]) }} empty={pendingTotal === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pending} layout="vertical" margin={{ left: 4, right: 16 }} barCategoryGap="32%">
              <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
              <XAxis type="number" allowDecimals={false} {...axis} />
              <YAxis type="category" dataKey="type" width={118} {...axis} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }} />
              <Bar dataKey="value" name="Pending" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title={tr('Task completion rate by team')} subtitle={tr('Share of tasks due to date that are completed (live)')} table={{ head: ['Team', 'Completion %', 'Overdue'], rows: teams.map((t) => [t.team, `${t.rate}%`, t.overdue]) }} empty={allDue.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={teams} margin={{ top: 8 }} barCategoryGap="38%">
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="team" {...axis} />
              <YAxis domain={[0, 100]} width={34} tickFormatter={(v) => `${v}%`} {...axis} />
              <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }} />
              <Bar dataKey="rate" name="Completion" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard className="lg:col-span-2" title={tr('Overdue tasks by team')} subtitle={tr('Open tasks past their deadline (live)')} table={{ head: ['Team', 'Overdue'], rows: teams.map((t) => [t.team, t.overdue]) }} empty={state.tasks.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={teams} layout="vertical" margin={{ left: 4, right: 16 }} barCategoryGap="34%">
              <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
              <XAxis type="number" allowDecimals={false} {...axis} />
              <YAxis type="category" dataKey="team" width={76} {...axis} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }} />
              <Bar dataKey="overdue" name="Overdue" fill="var(--chart-2)" radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  )
}
