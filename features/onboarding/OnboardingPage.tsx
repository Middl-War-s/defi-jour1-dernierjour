import { tr } from '../../lib/i18n/t'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from '../../lib/router'
import { Lock, Plus, UserPlus } from 'lucide-react'
import { useStore } from '../../lib/store'
import { DEPARTMENTS } from '../../lib/options'
import { fmtDate, fullName } from '../../lib/utils'
import { can, onboardingProgress, onboardingStatus, type OnboardingStatus } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, Progress, SearchInput, Segmented, Select } from '../../components/ui'
import { OnboardingStatusBadge } from '../../components/status'
import { Pagination, SortTh, Th, usePaged, type SortDir } from '../../components/table'

type SortKey = 'name' | 'start' | 'progress' | 'department'

export function OnboardingPage() {
  const { state, role, me } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | OnboardingStatus>('all')
  const [dept, setDept] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'start', dir: 'asc' })
  const [page, setPage] = useState(1)
  const canCreate = can(role, 'onboarding.create')

  const rows = useMemo(() => {
    const all = state.onboarding
      .filter((c) => (role === 'manager' ? c.managerId === me.id : true))
      .map((c) => {
        const e = state.employees.find((x) => x.id === c.employeeId)!
        return {
          c,
          e,
          mgr: state.employees.find((x) => x.id === c.managerId),
          hr: state.employees.find((x) => x.id === c.hrId),
          it: state.employees.find((x) => x.id === c.itId),
          p: onboardingProgress(state, c.id),
          s: onboardingStatus(state, c),
        }
      })
    return all
  }, [state, role, me.id])

  const counts = {
    all: rows.length,
    not_started: rows.filter((r) => r.s.status === 'not_started').length,
    in_progress: rows.filter((r) => r.s.status === 'in_progress').length,
    waiting: rows.filter((r) => r.s.status === 'waiting').length,
    paused: rows.filter((r) => r.s.status === 'paused').length,
    completed: rows.filter((r) => r.s.status === 'completed').length,
  }

  const filtered = rows
    .filter((r) => status === 'all' || r.s.status === status)
    .filter((r) => dept === 'all' || r.e.department === dept)
    .filter((r) => {
      const n = q.trim().toLowerCase()
      return !n || [fullName(r.e), r.e.title, tr(r.e.title), r.e.department, tr(r.e.department), fullName(r.mgr)].some((x) => x.toLowerCase().includes(n))
    })
    .sort((a, b) => {
      const m = sort.dir === 'asc' ? 1 : -1
      switch (sort.key) {
        case 'name':
          return m * fullName(a.e).localeCompare(fullName(b.e))
        case 'progress':
          return m * (a.p.pct - b.p.pct)
        case 'department':
          return m * a.e.department.localeCompare(b.e.department)
        default:
          return m * a.e.startDate.localeCompare(b.e.startDate)
      }
    })

  const paged = usePaged(filtered, page, 6)

  return (
    <>
      <PageHeader
        eyebrow={tr('Journey · Day one')}
        title={tr('Onboarding')}
        subtitle={role === 'manager' ? tr('Employees joining your team and their onboarding progress.') : tr('All new employee requests, their workflow status and progress across HR, IT and managers.')}
        actions={
          canCreate ? (
            <Button icon={Plus} onClick={() => navigate('/onboarding/new')}>{tr('Create Employee Request')}</Button>
          ) : (
            <Badge tone="neutral" icon={Lock}>{tr('Requests are created by HR and Admin')}</Badge>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label={tr('Filter by workflow status')}
            value={status}
            onChange={(v) => {
              setStatus(v)
              setPage(1)
            }}
            options={[
              { value: 'all', label: tr('All'), count: counts.all },
              { value: 'not_started', label: tr('Request sent'), count: counts.not_started },
              { value: 'in_progress', label: tr('In progress'), count: counts.in_progress },
              { value: 'waiting', label: tr('Waiting'), count: counts.waiting },
              { value: 'paused', label: tr('Paused'), count: counts.paused },
              { value: 'completed', label: tr('Validated'), count: counts.completed },
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput label={tr('Search onboarding requests')} value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={tr('Search name, position, manager')} className="sm:w-64" />
            <Select aria-label={tr('Filter by department')} value={dept} onChange={(e) => { setDept(e.target.value); setPage(1) }} className="sm:w-48">
              <option value="all">{tr('All departments')}</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{tr(d)}</option>
              ))}
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={UserPlus} title={tr('No onboarding requests found')} body={tr('Try another search or filter.')} action={canCreate ? <Button icon={Plus} onClick={() => navigate('/onboarding/new')}>{tr('Create Employee Request')}</Button> : undefined} />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[960px] text-[14px]">
                <thead className="border-b border-line bg-surface-2">
                  <tr>
                    <SortTh k="name" label={tr('Employee')} sort={sort} setSort={setSort} />
                    <SortTh k="department" label={tr('Department')} sort={sort} setSort={setSort} />
                    <SortTh k="start" label={tr('Start date')} sort={sort} setSort={setSort} />
                    <Th>{tr('Manager')}</Th>
                    <Th>{tr('HR · IT')}</Th>
                    <Th>{tr('Status')}</Th>
                    <SortTh k="progress" label={tr('Progress')} sort={sort} setSort={setSort} className="w-44" />
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((r) => (
                    <tr key={r.c.id} onClick={() => navigate(`/onboarding/${r.c.id}`)} className="cursor-pointer border-b border-line/70 transition-colors last:border-0 hover:bg-surface-2">
                      <td className="py-3.5 pr-4 pl-6">
                        <div className="flex items-center gap-3">
                          <Avatar employee={r.e} size={38} />
                          <div className="min-w-0">
                            <Link to={`/onboarding/${r.c.id}`} onClick={(ev) => ev.stopPropagation()} className="block truncate font-semibold text-ink hover:text-brand">
                              {fullName(r.e)}
                            </Link>
                            <p className="truncate text-[12.5px] text-ink-2">{tr(r.e.title)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 text-ink-2">{tr(r.e.department)}</td>
                      <td className="px-4 font-medium whitespace-nowrap text-ink tabular">{fmtDate(r.e.startDate)}</td>
                      <td className="px-4">
                        <span className="flex items-center gap-2 text-ink-2">
                          <Avatar employee={r.mgr} size={22} /> <span className="truncate">{fullName(r.mgr)}</span>
                        </span>
                      </td>
                      <td className="px-4">
                        <span className="flex -space-x-1.5" title={`${tr('HR')} : ${fullName(r.hr)} · IT : ${fullName(r.it)}`}>
                          <Avatar employee={r.hr} size={24} ring />
                          <Avatar employee={r.it} size={24} ring />
                        </span>
                        <span className="sr-only">{tr('HR')}{' '}{fullName(r.hr)}, IT {fullName(r.it)}</span>
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col items-start gap-1">
                          <OnboardingStatusBadge status={r.s.status} />
                          {r.s.reason && <span className="max-w-[180px] truncate text-[11.5px] text-ink-3">{r.s.reason}</span>}
                        </div>
                      </td>
                      <td className="py-3.5 pr-6 pl-4">
                        <div className="flex items-center gap-3">
                          <Progress value={r.p.pct} size="sm" tone={r.s.status === 'completed' ? 'success' : r.s.status === 'waiting' ? 'warning' : 'brand'} label={tr('{name} onboarding progress', { name: fullName(r.e) })} />
                          <span className="w-9 text-right text-[13px] font-semibold text-ink tabular">{r.p.pct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="flex flex-col divide-y divide-line md:hidden">
              {paged.rows.map((r) => (
                <li key={r.c.id}>
                  <Link to={`/onboarding/${r.c.id}`} className="flex flex-col gap-3 px-4 py-4 active:bg-surface-2">
                    <div className="flex items-center gap-3">
                      <Avatar employee={r.e} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">{fullName(r.e)}</p>
                        <p className="truncate text-[12.5px] text-ink-2">
                          {tr(r.e.title)} · {tr(r.e.department)}
                        </p>
                      </div>
                      <OnboardingStatusBadge status={r.s.status} />
                    </div>
                    <div className="flex items-center gap-3 text-[12.5px] text-ink-2">
                      <span className="whitespace-nowrap">{tr('Starts {date}', { date: r.e.startDate })}</span>
                      <Progress value={r.p.pct} size="sm" label={tr('Progress')} />
                      <span className="font-semibold text-ink tabular">{r.p.pct}%</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={paged.page} pages={paged.pages} total={filtered.length} pageSize={6} onPage={setPage} noun="requests" />
          </>
        )}
      </Card>
    </>
  )
}
