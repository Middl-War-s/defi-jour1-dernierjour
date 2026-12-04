import { tr } from '../../lib/i18n/t'
import { useState } from 'react'
import { dtf } from '../../lib/i18n/lang'
import { Link, useNavigate } from '../../lib/router'
import { motion } from 'framer-motion'
import { SparklesIcon } from '../../components/SparklesIcon'
import { PeopleIcon } from '../../components/PeopleIcon'
import { PersonPlusIcon } from '../../components/PersonPlusIcon'
import { DeveloperIcon } from '../../components/DeveloperIcon'
import { PersonMinusIcon } from '../../components/PersonMinusIcon'
import { ApprovedMailIcon } from '../../components/ApprovedMailIcon'
import {
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  Hourglass,
  Laptop,
  ListChecks,
  MailX,
  PackageOpen,
  Plus,
  Settings2,
  ShoppingCart,
  Truck,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { useStore } from '../../lib/store'
import type { AppState, Task } from '../../lib/types'
import { openITRequests, pendingApprovalsAll, approvalsFor, directory } from '../../lib/selectors'
import { cn, daysFromToday, fmtDate, fullName, parseISO, relativeDay, todayISO } from '../../lib/utils'
import { onboardingProgress, onboardingStatus, ONBOARDING_STAGES, type OnboardingStatus } from '../../lib/workflow'
import { Avatar, Button, Card, CardHeader, EmptyState, PageTitle, ProgressRing, Segmented, StatCard } from '../../components/ui'
import { OnboardingStatusBadge } from '../../components/status'
import { TaskDrawer, TaskRow } from '../../components/tasks'

export function OverviewPage() {
  const { state, me, role } = useStore()
  const navigate = useNavigate()
  const [taskId, setTaskId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'in_progress' | 'waiting' | 'paused' | 'completed'>('all')

  const T = todayISO()
  const activeEmployees = directory(state).filter((e) => e.status !== 'departed')
  const newEmployees = directory(state).filter((e) => e.status !== 'departed' && daysFromToday(e.startDate) <= 0 && daysFromToday(e.startDate) > -90)
  const activeCases = state.onboarding.filter((c) => !c.completedAt)
  const upcomingDepartures = state.offboarding.filter((c) => !c.completedAt && c.departureDate >= T)
  const itOpen = openITRequests(state)
  const approvals = pendingApprovalsAll(state)

  const cases = state.onboarding
    .map((c) => ({ c, e: state.employees.find((x) => x.id === c.employeeId)!, p: onboardingProgress(state, c.id), s: onboardingStatus(state, c) }))
    .filter((x) => (role === 'manager' ? x.c.managerId === me.id : true))
    .sort((a, b) => (a.s.status === 'completed' ? 1 : 0) - (b.s.status === 'completed' ? 1 : 0) || a.e.startDate.localeCompare(b.e.startDate))
  const counts = {
    all: cases.length,
    in_progress: cases.filter((x) => x.s.status === 'in_progress' || x.s.status === 'not_started').length,
    waiting: cases.filter((x) => x.s.status === 'waiting').length,
    paused: cases.filter((x) => x.s.status === 'paused').length,
    completed: cases.filter((x) => x.s.status === 'completed').length,
  }
  const shown = cases.filter((x) => filter === 'all' || (filter === 'in_progress' ? x.s.status === 'in_progress' || x.s.status === 'not_started' : x.s.status === filter))

  const myTasks = state.tasks
    .filter((t) => t.assigneeId === me.id && t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const myApprovals = approvalsFor(state, role, me.id)

  const hour = new Date().getHours()
  const greeting = hour < 12 ? tr('Good morning') : hour < 18 ? tr('Welcome back') : tr('Good evening')

  const heroActions: Record<typeof role, { primary: [string, string, LucideIcon]; secondary: [string, string] }> = {
    hr: { primary: ['Create Employee Request', '/onboarding/new', Plus], secondary: ['View Onboarding Plans', '/onboarding'] },
    it: { primary: ['Review IT Requests', '/equipment', Laptop], secondary: ['View Onboarding Plans', '/onboarding'] },
    manager: { primary: ['Review Approvals', '/tasks?view=approval', ClipboardCheck], secondary: ['View My Team', '/onboarding'] },
    admin: { primary: ['Configure Workflows', '/settings', Settings2], secondary: ['View Audit Log', '/history'] },
  }
  const ha = heroActions[role]
  const dueToday = myTasks.filter((t) => t.dueDate <= T).length
  const arrivalsWeek = directory(state).filter((e) => e.status === 'onboarding' && daysFromToday(e.startDate) >= 0 && daysFromToday(e.startDate) <= 14).length

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageTitle title={tr('Overview')} />
      {/* ------------------------------------------------ Hero */}
      <section aria-labelledby="hero-title" className="airflow relative overflow-hidden rounded-[22px] bg-brand-ink text-white shadow-card dark:border dark:border-line">
        <HeroArt />
        <div className="relative grid gap-8 p-6 sm:p-9 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:p-11">
          <div>
            <p className="mb-3 text-[12px] font-semibold tracking-[0.16em] text-accent-bright uppercase">
              {dtf({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
            </p>
            <h1 id="hero-title" className="text-[30px] leading-[1.08] font-bold tracking-[-0.025em] sm:text-[40px]">
              {greeting}, {me.firstName}.
            </h1>
            <p className="mt-3 max-w-xl text-[15.5px] leading-relaxed text-white/72">{tr('Manage your people journey, track onboarding progress, and keep every transition running smoothly — from the first day to the last.')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" variant="inverse" icon={ha.primary[2]} onClick={() => navigate(ha.primary[1])}>
                {tr(ha.primary[0])}
              </Button>
              <Button size="lg" variant="ghost" iconRight={ArrowRight} onClick={() => navigate(ha.secondary[1])} className="text-white ring-1 ring-white/25 hover:bg-white/10 hover:text-white">
                {tr(ha.secondary[0])}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.06] p-2 backdrop-blur-sm">
            {[
              { label: tr('My open tasks'), value: myTasks.length, sub: tr('{n} due or overdue', { n: dueToday }), to: '/tasks' },
              { label: tr('Approvals'), value: role === 'manager' || role === 'admin' ? myApprovals.total : approvals, sub: role === 'manager' ? tr('waiting for you') : tr('across teams'), to: '/tasks?view=approval' },
              { label: tr('Arrivals'), value: arrivalsWeek, sub: tr('next 14 days'), to: '/onboarding' },
            ].map((m) => (
              <Link key={m.label} to={m.to} className="rounded-xl px-3 py-3.5 transition-colors hover:bg-white/[0.07] sm:px-4">
                <p className="text-[28px] leading-none font-bold tabular">{m.value}</p>
                <p className="mt-2 text-[12.5px] font-semibold text-white/90">{m.label}</p>
                <p className="text-[11.5px] text-white/55">{m.sub}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Stats */}
      <section aria-label={tr('Key figures')} className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={PeopleIcon} label={tr('Total active employees')} value={activeEmployees.length} hint={tr('In this directory')} trend={{ value: `${newEmployees.length}`, up: true, good: true }} onClick={() => navigate('/employees')} />
        <StatCard icon={SparklesIcon} tone="accent" label={tr('New employees')} value={newEmployees.length} hint={tr('Joined in last 90 days')} onClick={() => navigate('/employees?status=onboarding')} />
        <StatCard icon={PersonPlusIcon} tone="info" label={tr('Onboarding in progress')} value={activeCases.length} hint={tr('{n} waiting', { n: counts.waiting })} onClick={() => navigate('/onboarding')} />
        <StatCard icon={DeveloperIcon} tone="warning" label={tr('Pending IT requests')} value={itOpen.length} hint={tr('{n} purchase pending', { n: itOpen.filter((r) => r.status === 'waiting_approval').length })} onClick={() => navigate('/equipment')} />
        <StatCard icon={PersonMinusIcon} tone="danger" label={tr('Upcoming departures')} value={upcomingDepartures.length} hint={tr('Declared departures')} onClick={() => navigate('/offboarding')} />
        <StatCard icon={ApprovedMailIcon} tone="success" label={tr('Pending approvals')} value={approvals} hint={tr('Tasks, purchases, closures')} onClick={() => navigate('/tasks?view=approval')} />
      </section>

      {/* ------------------------------------------------ Onboarding now + tasks */}
      <div className="grid gap-6 [&>*]:min-w-0 lg:gap-8 xl:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader title={role === 'manager' ? tr('My team — onboarding now') : tr('Employees onboarding now')} subtitle={tr('{n} onboarding files', { n: counts.all })} />
          <div className="px-5 pb-4 sm:px-6">
            <Segmented
              label={tr('Filter onboarding employees')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: tr('All'), count: counts.all },
                { value: 'in_progress', label: tr('In progress'), count: counts.in_progress },
                { value: 'waiting', label: tr('Waiting'), count: counts.waiting },
                { value: 'paused', label: tr('Paused'), count: counts.paused },
                { value: 'completed', label: tr('Validated'), count: counts.completed },
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState compact icon={UserPlus} title={tr('No employees match this filter')} />
          ) : (
            <motion.ul layout className="grid gap-3 px-5 pb-6 sm:grid-cols-2 sm:px-6">
              {shown.map(({ c, e, p, s }) => (
                <motion.li layout key={c.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
                  <EmployeeOnboardingCard state={state} caseId={c.id} employeeId={e.id} pct={p.pct} status={s.status} reason={s.reason} stage={p.currentStage} />
                </motion.li>
              ))}
            </motion.ul>
          )}
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title={tr('My tasks')}
            subtitle={myTasks.length ? tr('{from} open · {n} due or overdue', { from: myTasks.length, n: dueToday }) : tr('Assigned to you')}
            action={<Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => navigate('/tasks')}>{tr('View all')}</Button>}
          />
          {myTasks.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title={tr('You are all caught up')}
              body={role === 'admin' ? tr('Nothing is assigned to you personally. As administrator you can act on every task from Tasks & Approvals.') : tr('New tasks appear here as soon as a workflow assigns them to you.')}
            />
          ) : (
            <ul className="border-t border-line">
              {myTasks.slice(0, 7).map((t) => (
                <TaskRow key={t.id} task={t} onOpen={(x: Task) => setTaskId(x.id)} dense />
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* ------------------------------------------------ Events */}
      <UpcomingEvents state={state} />

      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} />
    </div>
  )
}

function EmployeeOnboardingCard({ state, caseId, employeeId, pct, status, reason, stage }: { state: AppState; caseId: string; employeeId: string; pct: number; status: OnboardingStatus; reason?: string; stage: number }) {
  const e = state.employees.find((x) => x.id === employeeId)!
  const mgr = state.employees.find((x) => x.id === e.managerId)
  const startIn = daysFromToday(e.startDate)
  return (
    <Link to={`/onboarding/${caseId}`} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop">
      <div className="flex items-start gap-3">
        <Avatar employee={e} size={46} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-ink">{fullName(e)}</p>
          <p className="truncate text-[13px] text-ink-2">{tr(e.title)}</p>
          <p className="truncate text-[12px] text-ink-3">{tr(e.department)}</p>
        </div>
        <ProgressRing value={pct} size={48} tone={status === 'completed' ? 'var(--success)' : status === 'waiting' || status === 'paused' ? 'var(--warning)' : 'var(--brand)'} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-[12.5px]">
        <div>
          <dt className="text-ink-3">{tr('Start date')}</dt>
          <dd className="font-semibold text-ink">
            {fmtDate(e.startDate)}
            {startIn > 0 && <span className="font-normal text-ink-3"> · {tr('in {n}d', { n: startIn })}</span>}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-ink-3">{tr('Manager')}</dt>
          <dd className="truncate font-semibold text-ink">{fullName(mgr)}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <OnboardingStatusBadge status={status} />
        <span className="truncate text-[12px] text-ink-3">{reason ?? (status === 'completed' ? tr('All stages completed') : `${tr('Stage {n}', { n: ONBOARDING_STAGES[stage].number })} · ${tr(ONBOARDING_STAGES[stage].title)}`)}</span>
      </div>
    </Link>
  )
}

interface EventItem {
  date: string
  icon: LucideIcon
  tone: string
  type: string
  title: string
  to: string
}

function UpcomingEvents({ state }: { state: AppState }) {
  const T = todayISO()
  const events: EventItem[] = []
  for (const c of state.onboarding) {
    const e = state.employees.find((x) => x.id === c.employeeId)!
    if (!c.completedAt && e.startDate >= T) events.push({ date: e.startDate, icon: UserPlus, tone: 'bg-info-soft text-info', type: tr('New arrival'), title: tr('{name} joins as {title}', { name: fullName(e), title: e.title }), to: `/onboarding/${c.id}` })
  }
  for (const r of state.equipmentRequests) {
    const e = state.employees.find((x) => x.id === r.employeeId)
    if (r.status === 'purchase_approved' && r.purchase?.expectedDelivery) events.push({ date: r.purchase.expectedDelivery, icon: Truck, tone: 'bg-accent-soft text-accent', type: tr('Equipment delivery'), title: tr('{item} for {name}', { item: tr(r.spec), name: fullName(e) }), to: '/equipment' })
    if (r.status === 'waiting_approval') events.push({ date: r.neededBy, icon: ShoppingCart, tone: 'bg-warning-soft text-warning', type: tr('Pending approval'), title: tr('{reference} · needed for {name}', { reference: r.purchase?.reference, name: fullName(e) }), to: '/tasks?view=approval' })
  }
  for (const t of state.tasks.filter((x) => x.status === 'pending_approval')) {
    const e = state.employees.find((x) => x.id === t.employeeId)
    events.push({ date: t.dueDate, icon: Hourglass, tone: 'bg-warning-soft text-warning', type: tr('Pending approval'), title: `${tr(t.title)}${e ? ` · ${fullName(e)}` : ''}`, to: '/tasks?view=approval' })
  }
  for (const c of state.offboarding.filter((x) => !x.completedAt)) {
    const e = state.employees.find((x) => x.id === c.employeeId)
    if (c.departureDate >= T) events.push({ date: c.departureDate, icon: UserMinus, tone: 'bg-danger-soft text-danger', type: tr('Departure'), title: tr('{name} — last day', { name: fullName(e) }), to: `/offboarding/${c.id}` })
    events.push({ date: c.closureDate, icon: MailX, tone: 'bg-brand-soft text-brand', type: c.closureDate < T ? tr('Account closure due') : tr('Account closure'), title: tr('Mailbox of {name}', { name: fullName(e) }), to: `/offboarding/${c.id}` })
  }
  events.sort((a, b) => a.date.localeCompare(b.date))

  const sum = (rows: AppState['inventory']) => rows.reduce((n, x) => n + x.total, 0)
  const total = sum(state.inventory)
  const avail = sum(state.inventory.filter((x) => x.status === 'available'))
  const byCat = ['Laptop', 'Monitor', 'Headset', 'Phone'].map((cat) => ({
    cat,
    available: sum(state.inventory.filter((x) => x.category === cat && x.status === 'available')),
    total: sum(state.inventory.filter((x) => x.category === cat)),
  }))

  return (
    <div className="grid gap-6 [&>*]:min-w-0 lg:gap-8 xl:grid-cols-[1.55fr_1fr]">
      <Card>
        <CardHeader title={tr('Upcoming events')} subtitle={tr('Arrivals, deliveries, approvals, departures and account closures')} />
        {events.length === 0 ? (
          <EmptyState compact icon={CalendarDays} title={tr('Nothing scheduled')} />
        ) : (
          <ol className="px-5 pb-5 sm:px-6">
            {events.slice(0, 8).map((ev, i) => {
              const Icon = ev.icon
              const overdue = ev.date < T
              return (
                <li key={i}>
                  <Link to={ev.to} className="group flex items-center gap-4 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface-2 sm:-mx-2">
                    <div className="w-14 shrink-0 text-center">
                      <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{dtf({ month: 'short' }).format(parseISO(ev.date))}</p>
                      <p className={cn('text-[22px] leading-tight font-bold tabular', overdue ? 'text-danger' : 'text-ink')}>{parseISO(ev.date).getDate()}</p>
                    </div>
                    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', ev.tone)}>
                      <Icon className="size-[17px]" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-ink-3">
                        {ev.type} · <span className={overdue ? 'text-danger' : ''}>{relativeDay(ev.date)}</span>
                      </p>
                      <p className="truncate text-[14px] font-semibold text-ink">{ev.title}</p>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      <Card>
        <CardHeader title={tr('Equipment availability')} subtitle={tr('{from} of {n} assets ready to assign', { from: avail, n: total })} action={<Link to="/equipment" className="text-[13px] font-semibold text-brand hover:underline">{tr('Inventory')}</Link>} />
        <ul className="flex flex-col gap-4 px-5 pt-1 pb-6 sm:px-6">
          {byCat.map((c) => (
            <li key={c.cat}>
              <div className="mb-1.5 flex items-center justify-between text-[13.5px]">
                <span className="flex items-center gap-2 font-semibold text-ink">
                  <PackageOpen className="size-4 text-ink-3" aria-hidden /> {tr(c.cat + 's')}
                </span>
                <span className={cn('font-semibold tabular', c.available === 0 ? 'text-danger' : 'text-ink-2')}>
                  {c.available === 0 ? tr('None available') : tr('{n} available', { n: c.available })} <span className="font-normal text-ink-3">/ {c.total}</span>
                </span>
              </div>
              <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                {Array.from({ length: c.total }).map((_, i) => (
                  <span key={i} className={cn('flex-1', i < c.available ? 'bg-success' : 'bg-surface-3')} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function HeroArt() {
  // Abstract airflow lines — a nod to FläktGroup's air-technology heritage. They span the whole
  // hero (under the greeting too) and flow left → right without stopping (see .airflow-flow).
  const lines = Array.from({ length: 11 }, (_, i) => ({
    d: `M-40 ${70 + i * 26} C 300 ${10 + i * 30}, 760 ${300 - i * 10}, 1240 ${60 + i * 28}`,
    strong: i % 3 === 0,
  }))
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1200 400" fill="none" preserveAspectRatio="none">
      <defs>
        <linearGradient id="hero-stroke" x1="0" x2="1">
          <stop offset="0" stopColor="#c2b59b" stopOpacity="0.28" />
          <stop offset="0.55" stopColor="#c2b59b" stopOpacity="0.6" />
          <stop offset="1" stopColor="#8fb3c7" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id="hero-glow" cx="0.75" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#3c6378" stopOpacity="0.55" />
          <stop offset="1" stopColor="#3c6378" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="400" fill="url(#hero-glow)" />
      {lines.map((l, i) => (
        <g key={i}>
          {/* faint full line */}
          <path d={l.d} stroke="url(#hero-stroke)" strokeOpacity={0.35} strokeWidth={l.strong ? 1.3 : 0.8} vectorEffect="non-scaling-stroke" />
          {/* bright dashes travelling along it, to the right */}
          <path
            d={l.d}
            className="airflow-flow"
            stroke="url(#hero-stroke)"
            strokeWidth={l.strong ? 1.8 : 1.1}
            strokeLinecap="round"
            strokeDasharray="140 260"
            vectorEffect="non-scaling-stroke"
            style={{ animationDuration: `${7 + (i % 4) * 1.5}s`, animationDelay: `${-i * 0.9}s` }}
          />
        </g>
      ))}
    </svg>
  )
}
