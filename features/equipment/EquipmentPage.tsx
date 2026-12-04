import { tr } from '../../lib/i18n/t'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from '../../lib/router'
import { ArrowRight, Ban, CheckCircle2, Headphones, Keyboard, Laptop, Lock, Monitor, MoreHorizontal, Package, PackagePlus, Plug, ShoppingCart, Smartphone, UserCheck, Wrench, IdCard, type LucideIcon } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Equipment, EquipmentCategory, EquipmentRequest } from '../../lib/types'
import { cn, fullName, relativeDay } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { LOCATIONS } from '../../lib/options'
import { Avatar, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Popover, SearchInput, Segmented, Select, StatCard, useToast } from '../../components/ui'
import { EquipmentStatusBadge, RequestStatusBadge, EQUIPMENT_STATUS_LABEL } from '../../components/status'
import { Pagination, SortTh, Th, usePaged, type SortDir } from '../../components/table'
import { RequestDialog } from './RequestDialog'

export const CATEGORY_ICON: Record<EquipmentCategory, LucideIcon> = {
  Laptop,
  Monitor,
  Keyboard,
  Headset: Headphones,
  Phone: Smartphone,
  'Docking station': Plug,
  Badge: IdCard,
}
const CATEGORIES = Object.keys(CATEGORY_ICON) as EquipmentCategory[]

export function EquipmentPage() {
  const { state, role } = useStore()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<'requests' | 'inventory'>(params.get('q') ? 'inventory' : 'requests')
  const [reqId, setReqId] = useState<string | null>(null)
  const isIT = can(role, 'equipment.manage')

  const eq = state.equipment
  // totals come from the server: some roles only see their own team's assets in the list
  const count = (s: Equipment['status']) => state.inventory.filter((x) => x.status === s).reduce((n, x) => n + x.total, 0)
  const openReqs = state.equipmentRequests.filter((r) => r.status !== 'assigned')

  return (
    <>
      <PageHeader
        eyebrow={tr('IT')}
        title={tr('IT Equipment')}
        subtitle={tr('Inventory and equipment requests. Availability drives the onboarding workflow: available items are reserved and assigned; unavailable items trigger a purchase request and put the onboarding on hold.')}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard icon={CheckCircle2} tone="success" label={tr('Available')} value={count('available')} hint={tr('Ready to reserve')} onClick={() => { setTab('inventory'); setParams({ status: 'available' }) }} />
        <StatCard icon={Lock} tone="accent" label={tr('Reserved')} value={count('reserved')} hint={tr('Held for new hires')} onClick={() => { setTab('inventory'); setParams({ status: 'reserved' }) }} />
        <StatCard icon={UserCheck} label={tr('Assigned')} value={count('assigned')} hint={tr('In use by employees')} onClick={() => { setTab('inventory'); setParams({ status: 'assigned' }) }} />
        <StatCard icon={Ban} tone="danger" label={tr('Unavailable')} value={count('unavailable') + count('maintenance')} hint={tr('Broken or in repair')} onClick={() => { setTab('inventory'); setParams({ status: 'unavailable' }) }} />
        <StatCard icon={ShoppingCart} tone="warning" label={tr('Open requests')} value={openReqs.length} hint={tr('{n} waiting for approval', { n: openReqs.filter((r) => r.status === 'waiting_approval').length })} onClick={() => setTab('requests')} />
      </div>

      <Segmented
        className="mb-4"
        label={tr('Equipment view')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'requests', label: tr('Equipment requests'), count: openReqs.length },
          { value: 'inventory', label: tr('Inventory'), count: eq.length },
        ]}
      />

      {tab === 'requests' ? <RequestsView onOpen={setReqId} isIT={isIT} /> : <InventoryView />}
      <RequestDialog requestId={reqId} onClose={() => setReqId(null)} />
    </>
  )
}

function RequestsView({ onOpen, isIT }: { onOpen: (id: string) => void; isIT: boolean }) {
  const { state } = useStore()
  const groups: { title: string; subtitle: string; filter: (r: EquipmentRequest) => boolean }[] = [
    { title: tr('Needs IT action'), subtitle: tr('Inventory checks, purchases to create, deliveries to record and items to assign'), filter: (r) => ['requested', 'unavailable', 'purchase_approved', 'reserved', 'purchase_rejected'].includes(r.status) },
    { title: tr('Waiting for approval'), subtitle: tr('Purchase requests pending a manager decision — onboarding on hold'), filter: (r) => r.status === 'waiting_approval' },
    { title: tr('Completed'), subtitle: tr('Assigned to the employee'), filter: (r) => r.status === 'assigned' },
  ]
  const nextAction: Partial<Record<EquipmentRequest['status'], string>> = {
    requested: 'Check inventory',
    unavailable: 'Create purchase request',
    purchase_approved: 'Record delivery',
    reserved: 'Assign to employee',
    purchase_rejected: 'Review',
    waiting_approval: 'Approve or reject',
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-5 sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <FlowExplainer title={tr('Case A · Equipment available')} tone="success" steps={[tr('IT checks inventory'), tr('Reserves the item'), tr('Assigns it to the employee'), tr('Onboarding continues')]} />
          <FlowExplainer title={tr('Case B · Equipment unavailable')} tone="warning" steps={[tr('Marked unavailable'), tr('Purchase request · Pending'), tr('Onboarding on hold, people notified'), tr('Delivered → workflow resumes')]} />
        </div>
      </Card>
      {groups.map((g) => {
        const rows = state.equipmentRequests.filter(g.filter).sort((a, b) => a.neededBy.localeCompare(b.neededBy))
        if (g.title === tr('Completed') && rows.length > 6) rows.length = 6
        return (
          <Card key={g.title}>
            <CardHeader title={g.title} subtitle={g.subtitle} />
            {rows.length === 0 ? (
              <EmptyState compact icon={Package} title={tr('Nothing here')} body={tr('Requests appear as onboarding files are created.')} />
            ) : (
              <ul className="border-t border-line">
                {rows.map((r) => {
                  const e = state.employees.find((x) => x.id === r.employeeId)
                  const Icon = CATEGORY_ICON[r.category]
                  const item = state.equipment.find((x) => x.id === r.equipmentId)
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => onOpen(r.id)} className="group flex w-full flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/70 px-5 py-3.5 text-left transition-colors last:border-0 hover:bg-surface-2 sm:px-6">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-surface-3 text-ink-2">
                          <Icon className="size-[18px]" aria-hidden />
                        </span>
                        <span className="min-w-[180px] flex-1">
                          <span className="block text-[14px] font-semibold text-ink">
                            {tr(r.category)} · <span className="font-medium text-ink-2">{item ? item.assetId : tr(r.spec)}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-ink-3">
                            <Avatar employee={e} size={16} /> {tr('{name} · needed {from}', { name: fullName(e), from: relativeDay(r.neededBy).toLowerCase() })}
                            {r.purchase && ` · ${r.purchase.reference}`}
                          </span>
                        </span>
                        <RequestStatusBadge status={r.status} />
                        {nextAction[r.status] && (isIT || r.status === 'waiting_approval') && (
                          <span className="hidden items-center gap-1 text-[13px] font-semibold text-brand sm:inline-flex">
                            {tr(nextAction[r.status]!)} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function FlowExplainer({ title, steps, tone }: { title: string; steps: string[]; tone: 'success' | 'warning' }) {
  return (
    <div className={cn('rounded-2xl border p-4', tone === 'success' ? 'border-success/25 bg-success-soft/50' : 'border-warning/25 bg-warning-soft/50')}>
      <p className={cn('mb-3 text-[13px] font-semibold', tone === 'success' ? 'text-success' : 'text-warning')}>{title}</p>
      <ol className="flex flex-wrap items-center gap-y-2 text-[12.5px] font-semibold text-ink">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center">
            <span className="rounded-full bg-surface px-2.5 py-1 shadow-soft">
              <span className="mr-1 text-ink-3 tabular">{i + 1}</span>
              {s}
            </span>
            {i < steps.length - 1 && <ArrowRight className="mx-1 size-3.5 text-ink-3" aria-hidden />}
          </li>
        ))}
      </ol>
    </div>
  )
}

type SortKey = 'name' | 'asset' | 'category' | 'status'

function InventoryView() {
  const { state, actions, role } = useStore()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? 'all'
  const [cat, setCat] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'category', dir: 'asc' })
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<null | { item: Equipment; to: 'available' | 'maintenance' | 'unavailable' }>(null)
  const isIT = can(role, 'equipment.manage')

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (!v || v === 'all') p.delete(k)
    else p.set(k, v)
    setParams(p, { replace: true })
    setPage(1)
  }

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase()
    return state.equipment
      .filter((x) => status === 'all' || x.status === status || (status === 'unavailable' && x.status === 'maintenance'))
      .filter((x) => cat === 'all' || x.category === cat)
      .filter((x) => {
        if (!n) return true
        const who = fullName(state.employees.find((e) => e.id === x.assignedTo))
        return [x.name, x.assetId, x.category, tr(x.category), x.location, x.assignedTo ? who : ''].some((s) => s.toLowerCase().includes(n))
      })
      .sort((a, b) => {
        const m = sort.dir === 'asc' ? 1 : -1
        const key = { name: 'name', asset: 'assetId', category: 'category', status: 'status' }[sort.key] as keyof Equipment
        return m * String(a[key]).localeCompare(String(b[key])) || a.assetId.localeCompare(b.assetId)
      })
  }, [state, q, status, cat, sort])
  const paged = usePaged(rows, page, 10)

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchInput label={tr('Search inventory')} value={q} onChange={(v) => setParam('q', v)} placeholder={tr('Asset ID, model, employee')} className="sm:w-64" />
          <Select aria-label={tr('Filter by category')} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1) }} className="sm:w-44">
            <option value="all">{tr('All categories')}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{tr(c)}</option>
            ))}
          </Select>
          <Select aria-label={tr('Filter by availability')} value={status} onChange={(e) => setParam('status', e.target.value)} className="sm:w-44">
            <option value="all">{tr('All statuses')}</option>
            {(Object.keys(EQUIPMENT_STATUS_LABEL) as Equipment['status'][]).map((s) => (
              <option key={s} value={s}>
                {tr(EQUIPMENT_STATUS_LABEL[s])}
              </option>
            ))}
          </Select>
        </div>
        {isIT && (
          <Button icon={PackagePlus} onClick={() => setAdding(true)}>{tr('Add equipment')}</Button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Package} title={tr('No equipment matches')} body={tr('Clear the search or filters to see the full inventory.')} action={<Button variant="outline" onClick={() => { setParams({}); setCat('all') }}>{tr('Clear filters')}</Button>} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-[14px]">
              <thead className="border-b border-line bg-surface-2">
                <tr>
                  <SortTh k="name" label={tr('Equipment')} sort={sort} setSort={setSort} />
                  <SortTh k="asset" label={tr('Asset ID')} sort={sort} setSort={setSort} />
                  <SortTh k="category" label={tr('Category')} sort={sort} setSort={setSort} />
                  <SortTh k="status" label={tr('Availability')} sort={sort} setSort={setSort} />
                  <Th>{tr('Assigned to')}</Th>
                  <Th>{tr('Condition')}</Th>
                  <Th>{tr('Location')}</Th>
                  {isIT && <Th className="w-12"><span className="sr-only">{tr('Actions')}</span></Th>}
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((x) => {
                  const Icon = CATEGORY_ICON[x.category]
                  const who = state.employees.find((e) => e.id === x.assignedTo)
                  const req = state.equipmentRequests.find((r) => r.id === x.reservedFor)
                  const reservedFor = state.employees.find((e) => e.id === req?.employeeId)
                  return (
                    <tr key={x.id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-surface-2">
                      <td className="py-3 pr-4 pl-6">
                        <span className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-ink-2">
                            <Icon className="size-4" aria-hidden />
                          </span>
                          <span className="font-semibold text-ink">{x.name}</span>
                        </span>
                      </td>
                      <td className="px-4 font-mono text-[12.5px] text-ink-2">{x.assetId}</td>
                      <td className="px-4 text-ink-2">{tr(x.category)}</td>
                      <td className="px-4">
                        <EquipmentStatusBadge status={x.status} />
                      </td>
                      <td className="px-4">
                        {who ? (
                          <Link to={`/employees/${who.id}`} className="flex items-center gap-2 text-ink hover:text-brand">
                            <Avatar employee={who} size={22} /> {fullName(who)}
                          </Link>
                        ) : reservedFor ? (
                          <span className="text-[13px] text-ink-3">{tr('Reserved for {name}', { name: fullName(reservedFor) })}</span>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </td>
                      <td className="px-4 text-ink-2">{tr(x.condition)}</td>
                      <td className="px-4 whitespace-nowrap text-ink-2">{tr(x.location) || '—'}</td>
                      {isIT && (
                        <td className="pr-6 pl-2">
                          {x.status !== 'reserved' && (
                            <Popover
                              label={tr('Actions for {asset}', { asset: x.assetId })}
                              width={220}
                              trigger={({ toggle, open, id }) => (
                                <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id} aria-label={tr('Actions for {asset}', { asset: x.assetId })} className="flex size-8 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-3 hover:text-ink">
                                  <MoreHorizontal className="size-4" />
                                </button>
                              )}
                            >
                              {(close) => (
                                <div className="p-1.5">
                                  {x.status !== 'available' && <MenuItem icon={CheckCircle2} label={x.status === 'assigned' ? tr('Return to stock') : tr('Mark available')} onClick={() => { close(); setConfirm({ item: x, to: 'available' }) }} />}
                                  {x.status !== 'maintenance' && <MenuItem icon={Wrench} label={tr('Send to maintenance')} onClick={() => { close(); setConfirm({ item: x, to: 'maintenance' }) }} />}
                                  {x.status !== 'unavailable' && <MenuItem icon={Ban} label={tr('Mark unavailable')} onClick={() => { close(); setConfirm({ item: x, to: 'unavailable' }) }} />}
                                </div>
                              )}
                            </Popover>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={paged.page} pages={paged.pages} total={rows.length} pageSize={10} onPage={setPage} noun="assets" />
        </>
      )}

      <AddEquipmentModal open={adding} onClose={() => setAdding(false)} onAdd={async (it) => { const saved = await actions.addEquipment(it); if (saved) toast({ tone: 'success', title: tr('Equipment added'), body: tr('{item} is now available.', { item: it.name }) }); return saved }} />
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.to === 'available' ? (confirm.item.status === 'assigned' ? tr('Return to stock?') : tr('Mark as available?')) : confirm?.to === 'maintenance' ? tr('Send to maintenance?') : tr('Mark as unavailable?')}
        tone={confirm?.to === 'available' ? 'primary' : 'destructive'}
        confirmLabel={tr('Confirm')}
        body={
          confirm && (
            <>
              <strong className="text-ink">{confirm.item.assetId} · {confirm.item.name}</strong>
              {confirm.item.assignedTo ? ` ${tr('is assigned to {name} and will be unassigned.', { name: fullName(state.employees.find((e) => e.id === confirm.item.assignedTo)) })}` : '.'} {tr('Purchased {date}.', { date: confirm.item.purchasedAt })}
            </>
          )
        }
        onConfirm={() => {
          if (!confirm) return
          const { item, to } = confirm
          void actions.setEquipmentStatus(item.id, to).then((saved) => saved && toast({ tone: 'success', title: tr('Inventory updated'), body: tr('{asset} is now {status_lc}.', { asset: item.assetId, status_lc: EQUIPMENT_STATUS_LABEL[to] }) }))
        }}
      />
    </Card>
  )
}

function MenuItem({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium text-ink hover:bg-surface-3">
      <Icon className="size-4 text-ink-3" aria-hidden /> {label}
    </button>
  )
}

function AddEquipmentModal({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (i: Omit<Equipment, 'id' | 'assetId' | 'status' | 'purchasedAt'>) => Promise<boolean> }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<EquipmentCategory>('Laptop')
  const [condition, setCondition] = useState<Equipment['condition']>('New')
  const [location, setLocation] = useState('Lyon — IT store')
  const [err, setErr] = useState('')
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Add equipment')}
      description={tr('New items are added as available and can be reserved immediately.')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button
            icon={PackagePlus}
            onClick={async () => {
              if (name.trim().length < 3) return setErr(tr('Enter the model name (3+ characters).'))
              if (!(await onAdd({ name: name.trim(), category, condition, location }))) return
              setName('')
              setErr('')
              onClose()
            }}
          >{tr('Add to inventory')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Model')} required error={err} className="sm:col-span-2" htmlFor="eq-name">
          <Input id="eq-name" value={name} invalid={!!err} onChange={(e) => { setName(e.target.value); setErr('') }} placeholder={tr('e.g. Dell Latitude 7450 · 16 GB')} />
        </Field>
        <Field label={tr('Category')} htmlFor="eq-cat">
          <Select id="eq-cat" value={category} onChange={(e) => setCategory(e.target.value as EquipmentCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{tr(c)}</option>
            ))}
          </Select>
        </Field>
        <Field label={tr('Condition')} htmlFor="eq-cond">
          <Select id="eq-cond" value={condition} onChange={(e) => setCondition(e.target.value as Equipment['condition'])}>
            {['New', 'Excellent', 'Good', 'Fair'].map((c) => (
              <option key={c} value={c}>{tr(c)}</option>
            ))}
          </Select>
        </Field>
        <Field label={tr('Location')} className="sm:col-span-2" htmlFor="eq-loc">
          <Select id="eq-loc" value={location} onChange={(e) => setLocation(e.target.value)}>
            {LOCATIONS.map((l) => (
              <option key={l} value={`${l.split(',')[0]} — IT store`}>{tr('{name} — IT store', { name: l.split(',')[0] })}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}
