import { directory } from '../../lib/selectors'
import { tr } from '../../lib/i18n/t'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from '../../lib/router'
import { LayoutGrid, List, Mail, MapPin, Phone, Plus, Users } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { EmployeeStatus } from '../../lib/types'
import { DEPARTMENTS } from '../../lib/options'
import { cn, fmtDate, fullName } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, EmptyState, IconButton, PageHeader, SearchInput, Select, type Tone } from '../../components/ui'
import { Pagination, SortTh, Th, usePaged, type SortDir } from '../../components/table'

export const EMP_STATUS: Record<EmployeeStatus, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  onboarding: { label: 'Onboarding', tone: 'info' },
  offboarding: { label: 'Leaving', tone: 'warning' },
  departed: { label: 'Departed', tone: 'neutral' },
}

export function EmployeesPage() {
  const { state, role } = useStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('all')
  const [title, setTitle] = useState('all')
  const status = params.get('status') ?? 'all'
  const [layout, setLayout] = useState<'grid' | 'list'>('grid')
  const [sort, setSort] = useState<{ key: 'name' | 'start' | 'department'; dir: SortDir }>({ key: 'name', dir: 'asc' })
  const [page, setPage] = useState(1)

  const people = useMemo(() => directory(state), [state])
  const titles = useMemo(() => [...new Set(people.map((e) => e.title).filter(Boolean))].sort(), [people])
  const rows = people
    .filter((e) => dept === 'all' || e.department === dept)
    .filter((e) => title === 'all' || e.title === title)
    .filter((e) => status === 'all' || e.status === status)
    .filter((e) => {
      const n = q.trim().toLowerCase()
      return !n || [fullName(e), e.email, e.title, tr(e.title)].some((x) => x.toLowerCase().includes(n))
    })
    .sort((a, b) => {
      const m = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'start') return m * a.startDate.localeCompare(b.startDate)
      if (sort.key === 'department') return m * a.department.localeCompare(b.department)
      return m * a.lastName.localeCompare(b.lastName)
    })
  const paged = usePaged(rows, page, layout === 'grid' ? 12 : 12)

  return (
    <>
      <PageHeader
        eyebrow={tr('People')}
        title={tr('Employee Directory')}
        subtitle={tr('{n} people across {from} departments.', { n: people.filter((e) => e.status !== 'departed').length, from: new Set(people.map((e) => e.department)).size })}
        actions={can(role, 'employee.create') ? <Button icon={Plus} onClick={() => navigate('/onboarding/new')}>{tr('Add employee')}</Button> : undefined}
      />
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center">
          <SearchInput label={tr('Search by name')} value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={tr('Search by name, email or title')} className="lg:w-72" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <Select aria-label={tr('Filter by department')} value={dept} onChange={(e) => { setDept(e.target.value); setPage(1) }} className="lg:w-44">
              <option value="all">{tr('All departments')}</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{tr(d)}</option>
              ))}
            </Select>
            <Select aria-label={tr('Filter by job title')} value={title} onChange={(e) => { setTitle(e.target.value); setPage(1) }} className="lg:w-48">
              <option value="all">{tr('All job titles')}</option>
              {titles.map((t) => (
                <option key={t} value={t}>{tr(t)}</option>
              ))}
            </Select>
            <Select
              aria-label={tr('Filter by status')}
              value={status}
              onChange={(e) => {
                const p = new URLSearchParams(params)
                if (e.target.value === 'all') p.delete('status')
                else p.set('status', e.target.value)
                setParams(p, { replace: true })
                setPage(1)
              }}
              className="col-span-2 sm:col-span-1 lg:w-40"
            >
              <option value="all">{tr('All statuses')}</option>
              {(Object.keys(EMP_STATUS) as EmployeeStatus[]).map((s) => (
                <option key={s} value={s}>
                  {tr(EMP_STATUS[s].label)}
                </option>
              ))}
            </Select>
          </div>
          <div className="ml-auto hidden gap-1 rounded-xl bg-surface-3 p-1 sm:flex" role="group" aria-label={tr('Layout')}>
            <IconButton icon={LayoutGrid} label={tr('Grid view')} aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')} className={cn('size-8', layout === 'grid' && 'bg-surface text-ink shadow-soft')} />
            <IconButton icon={List} label={tr('List view')} aria-pressed={layout === 'list'} onClick={() => setLayout('list')} className={cn('size-8', layout === 'list' && 'bg-surface text-ink shadow-soft')} />
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={Users} title={tr('No employees match')} body={tr('Try another name or clear the filters.')} />
        ) : layout === 'grid' ? (
          <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3 2xl:grid-cols-4">
            {paged.rows.map((e) => {
              const mgr = state.employees.find((x) => x.id === e.managerId)
              return (
                <li key={e.id}>
                  <Link to={`/employees/${e.id}`} className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop">
                    <div className="flex items-start justify-between">
                      <Avatar employee={e} size={52} />
                      <Badge tone={EMP_STATUS[e.status].tone} dot>
                        {tr(EMP_STATUS[e.status].label)}
                      </Badge>
                    </div>
                    <p className="mt-3 text-[15.5px] font-semibold text-ink">{fullName(e)}</p>
                    <p className="text-[13px] text-ink-2">{tr(e.title)}</p>
                    <p className="text-[12.5px] text-ink-3">{tr(e.department)}</p>
                    <div className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-[12.5px] text-ink-2">
                      <span className="flex items-center gap-2 truncate"><Mail className="size-3.5 shrink-0 text-ink-3" aria-hidden /> <span className="truncate">{e.email}</span></span>
                      <span className="flex items-center gap-2"><Phone className="size-3.5 text-ink-3" aria-hidden /> {e.phone || '—'}</span>
                      <span className="flex items-center gap-2"><MapPin className="size-3.5 text-ink-3" aria-hidden /> {tr(e.location) || '—'}</span>
                    </div>
                    <p className="mt-3 text-[12px] text-ink-3">
                      {mgr ? `${tr('Reports to {name}', { name: fullName(mgr) })} · ` : ''}{tr('Since {date}', { date: e.startDate })}
                    </p>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-[14px]">
              <thead className="border-b border-line bg-surface-2">
                <tr>
                  <SortTh k="name" label={tr('Name')} sort={sort} setSort={setSort} />
                  <SortTh k="department" label={tr('Department')} sort={sort} setSort={setSort} />
                  <Th>{tr('Contact')}</Th>
                  <Th>{tr('Manager')}</Th>
                  <SortTh k="start" label={tr('Start date')} sort={sort} setSort={setSort} />
                  <Th>{tr('Status')}</Th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((e) => {
                  const mgr = state.employees.find((x) => x.id === e.managerId)
                  return (
                    <tr key={e.id} onClick={() => navigate(`/employees/${e.id}`)} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-surface-2">
                      <td className="py-3 pr-4 pl-6">
                        <span className="flex items-center gap-3">
                          <Avatar employee={e} size={34} />
                          <span>
                            <Link to={`/employees/${e.id}`} onClick={(ev) => ev.stopPropagation()} className="block font-semibold text-ink hover:text-brand">{fullName(e)}</Link>
                            <span className="block text-[12.5px] text-ink-2">{tr(e.title)}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 text-ink-2">{tr(e.department)}</td>
                      <td className="px-4 text-[13px] text-ink-2">{e.email}</td>
                      <td className="px-4 text-ink-2">{fullName(mgr)}</td>
                      <td className="px-4 text-ink-2 tabular">{fmtDate(e.startDate)}</td>
                      <td className="pr-6 pl-4">
                        <Badge tone={EMP_STATUS[e.status].tone} dot>{tr(EMP_STATUS[e.status].label)}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={paged.page} pages={paged.pages} total={rows.length} pageSize={12} onPage={setPage} noun="employees" />
      </Card>
    </>
  )
}
