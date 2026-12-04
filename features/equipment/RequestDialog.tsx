import { tr } from '../../lib/i18n/t'
import { useEffect, useState } from 'react'
import { Link } from '../../lib/router'
import { Ban, CheckCircle2, PackageCheck, PackageSearch, ShoppingCart, ThumbsDown, ThumbsUp, Truck, UserCheck } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { EquipmentRequest } from '../../lib/types'
import { addDays, cn, currency, fmtDate, fmtDateTime, fullName, todayISO } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { LOCATIONS } from '../../lib/options'
import { Avatar, Badge, Button, Field, Input, KeyValue, Modal, Select, Textarea, useToast } from '../../components/ui'
import { EquipmentStatusBadge, RequestStatusBadge } from '../../components/status'

const FLOW_A = ['Inventory check', 'Reserved', 'Assigned']
const FLOW_B = ['Inventory check', 'Unavailable', 'Purchase request', 'Approval', 'Delivery', 'Assigned']

function flowIndex(r: EquipmentRequest): { flow: string[]; index: number } {
  const b = !!r.purchase || r.status === 'unavailable'
  if (!b) return { flow: FLOW_A, index: r.status === 'requested' ? 0 : r.status === 'reserved' ? 1 : 3 }
  const idx = { requested: 0, unavailable: 1, waiting_approval: 3, purchase_approved: 4, purchase_rejected: 3, reserved: 5, assigned: 6 }[r.status]
  return { flow: FLOW_B, index: idx }
}

/** Detailed equipment request view with the IT / approver actions for its current state. */
export function RequestDialog({ requestId, onClose }: { requestId: string | null; onClose: () => void }) {
  const { state, actions, role, me } = useStore()
  const toast = useToast()
  const r = state.equipmentRequests.find((x) => x.id === requestId)
  const [mode, setMode] = useState<'view' | 'purchase' | 'receive' | 'decide-approve' | 'decide-reject'>('view')
  const [cost, setCost] = useState('')
  const [supplier, setSupplier] = useState('Dell Technologies France')
  const [justification, setJustification] = useState('')
  const [note, setNote] = useState('')
  const [delivery, setDelivery] = useState(addDays(todayISO(), 5))
  const [assetName, setAssetName] = useState('')
  const [loc, setLoc] = useState('Lyon — IT store')
  const [err, setErr] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    setMode('view')
    setErr({})
    setChecked(false)
    setNote('')
    if (r) {
      setJustification(tr('No {category_lc} matching “{item}” available in stock for the onboarding of {name}.', { category_lc: r.category, item: r.spec, name: fullName(state.employees.find((e) => e.id === r.employeeId)) }))
      setAssetName(r.spec)
      setCost(r.category === 'Laptop' ? '1650' : r.category === 'Monitor' ? '320' : '120')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId])

  if (!r) return <Modal open={false} onClose={onClose} title="" />
  const e = state.employees.find((x) => x.id === r.employeeId)
  const item = state.equipment.find((x) => x.id === r.equipmentId)
  const available = state.equipment.filter((x) => x.category === r.category && x.status === 'available')
  const isIT = can(role, 'equipment.manage')
  const canApprove = r.status === 'waiting_approval' && r.purchase && (role === 'admin' || (can(role, 'approve') && r.purchase.approverId === me.id))
  const { flow, index } = flowIndex(r)

  const title = tr('{category} request · {name}', { category: r.category, name: fullName(e) })

  let footer: React.ReactNode = <Button variant="outline" onClick={onClose}>{tr('Close')}</Button>
  if (mode === 'purchase') {
    footer = (
      <>
        <Button variant="outline" onClick={() => setMode('view')}>{tr('Back')}</Button>
        <Button
          icon={ShoppingCart}
          onClick={async () => {
            const er: Record<string, string> = {}
            const n = Number(cost)
            if (!cost || Number.isNaN(n) || n <= 0) er.cost = tr('Enter an estimated cost greater than 0.')
            if (!supplier.trim()) er.supplier = tr('Enter a supplier.')
            if (justification.trim().length < 10) er.justification = tr('Give a short justification (10+ characters).')
            setErr(er)
            if (Object.keys(er).length) return
            if (r.status === 'requested' && !(await actions.markUnavailable(r.id))) return
            if (!(await actions.createPurchaseRequest(r.id, { estimatedCost: n, supplier: supplier.trim(), justification: justification.trim() }))) return
            toast({ tone: 'warning', title: tr('Purchase request created'), body: tr('Pending approval. Onboarding is on hold for this item and the manager has been notified.') })
            setMode('view')
          }}
        >{tr('Submit purchase request')}</Button>
      </>
    )
  } else if (mode === 'receive') {
    footer = (
      <>
        <Button variant="outline" onClick={() => setMode('view')}>{tr('Back')}</Button>
        <Button
          icon={PackageCheck}
          onClick={async () => {
            if (assetName.trim().length < 3) return setErr({ assetName: tr('Enter the model received.') })
            if (!(await actions.receivePurchase(r.id, assetName.trim(), loc))) return
            toast({ tone: 'success', title: tr('Delivery received'), body: tr('Added to inventory and reserved. You can now assign it.') })
            setMode('view')
          }}
        >{tr('Add to inventory & reserve')}</Button>
      </>
    )
  } else if (mode === 'decide-approve' || mode === 'decide-reject') {
    const approve = mode === 'decide-approve'
    footer = (
      <>
        <Button variant="outline" onClick={() => setMode('view')}>{tr('Back')}</Button>
        <Button
          variant={approve ? 'primary' : 'destructive'}
          icon={approve ? ThumbsUp : ThumbsDown}
          onClick={async () => {
            if (!approve && note.trim().length < 3) return setErr({ note: tr('A reason is required to reject.') })
            if (approve && delivery < todayISO()) return setErr({ delivery: tr('Expected delivery cannot be in the past.') })
            if (!(await actions.decidePurchase(r.id, approve, note.trim(), delivery))) return
            toast(approve ? { tone: 'success', title: tr('Purchase approved'), body: tr('IT has been notified to place the order.') } : { tone: 'danger', title: tr('Purchase rejected'), body: tr('IT has been notified.') })
            setMode('view')
          }}
        >{approve ? tr('Confirm approval') : tr('Confirm rejection')}
        </Button>
      </>
    )
  }

  return (
    <Modal open={!!requestId} onClose={onClose} title={title} description={<span className="inline-flex flex-wrap items-center gap-2"><RequestStatusBadge status={r.status} /> <span>{tr('Needed by {date}', { date: r.neededBy })}</span></span>} size="lg" footer={footer}>
      {mode === 'view' && (
        <div className="flex flex-col gap-6">
          {/* Flow */}
          <div>
            <p className="mb-3 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">{flow === FLOW_A ? tr('Case A — equipment available') : tr('Case B — equipment unavailable')}</p>
            <ol className="flex flex-wrap items-center gap-y-2">
              {flow.map((s, i) => {
                const done = i < index
                const cur = i === index
                return (
                  <li key={s} className="flex items-center">
                    <span className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold', done ? 'bg-success-soft text-success' : cur ? 'bg-brand-soft text-brand-strong ring-1 ring-brand/40' : 'bg-surface-3 text-ink-3')}>
                      {done && <CheckCircle2 className="size-3.5" aria-hidden />}
                      {tr(s)}
                      {cur && <span className="sr-only">{' '}{tr('(current)')}</span>}
                    </span>
                    {i < flow.length - 1 && <span className={cn('mx-1 h-px w-4', done ? 'bg-success' : 'bg-line-strong')} aria-hidden />}
                  </li>
                )
              })}
            </ol>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-surface-2 p-4 sm:grid-cols-4">
            <KeyValue label={tr('Employee')}>
              <Link to={`/onboarding/${r.caseId}`} onClick={onClose} className="text-brand hover:underline">{fullName(e)}</Link>
            </KeyValue>
            <KeyValue label={tr('Category')}>{tr(r.category)}</KeyValue>
            <KeyValue label={tr('Specification')}>{tr(r.spec)}</KeyValue>
            <KeyValue label={tr('Asset')}>{item ? item.assetId : '—'}</KeyValue>
          </dl>

          {r.purchase && (
            <section className="rounded-2xl border border-line">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <ShoppingCart className="size-4 text-ink-3" aria-hidden />{' '}{tr('Purchase request')}{' '}{r.purchase.reference}
                </h3>
                <Badge tone={r.purchase.status === 'approved' ? 'success' : r.purchase.status === 'rejected' ? 'danger' : 'warning'}>
                  {r.purchase.status === 'pending' ? tr('Waiting for approval') : r.purchase.status === 'approved' ? tr('Approved') : tr('Rejected')}
                </Badge>
              </div>
              <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
                <KeyValue label={tr('Estimated cost')}>{currency.format(r.purchase.estimatedCost)}</KeyValue>
                <KeyValue label={tr('Supplier')}>{r.purchase.supplier}</KeyValue>
                <KeyValue label={tr('Approver')}>{fullName(state.employees.find((x) => x.id === r.purchase!.approverId))}</KeyValue>
                {r.purchase.expectedDelivery && <KeyValue label={tr('Expected delivery')}>{fmtDate(r.purchase.expectedDelivery)}</KeyValue>}
                {r.purchase.decisionNote && <KeyValue label={tr('Decision note')}>{r.purchase.decisionNote}</KeyValue>}
              </dl>
              <p className="border-t border-line px-4 py-3 text-[13px] text-ink-2">{r.purchase.justification}</p>
            </section>
          )}

          {/* IT: inventory check */}
          {isIT && r.status === 'requested' && (
            <section className="rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-ink">{tr('1 · Check inventory')}</h3>
                  <p className="text-[13px] text-ink-2">{tr('Look for an available {category_lc} before ordering.', { category_lc: r.category })}</p>
                </div>
                {!checked && <Button icon={PackageSearch} onClick={() => setChecked(true)}>{tr('Check inventory')}</Button>}
              </div>
              {checked &&
                (available.length ? (
                  <ul className="mt-4 flex flex-col gap-2">
                    <p className="text-[13px] font-semibold text-success">{tr('{n} available — reserve one to continue (Case A)', { n: available.length })}</p>
                    {available.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-ink">{a.name}</p>
                          <p className="text-[12px] text-ink-3">
                            {a.assetId} · {tr(a.condition)} · {tr(a.location)}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            if (!(await actions.reserveEquipment(r.id, a.id))) return
                            toast({ tone: 'success', title: tr('Equipment reserved'), body: tr('{asset} reserved for {name}', { asset: a.assetId, name: fullName(e) }) })
                          }}
                        >{tr('Reserve')}</Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-4 flex flex-col gap-3 rounded-xl border border-danger/25 bg-danger-soft p-4">
                    <p className="flex items-center gap-2 text-[13.5px] font-semibold text-danger">
                      <Ban className="size-4" aria-hidden /> {tr('No {category_lc} available in inventory (Case B)', { category_lc: r.category })}
                    </p>
                    <p className="text-[13px] text-ink-2">{tr('Mark it unavailable to place the onboarding on hold and open a purchase request for approval.')}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        onClick={async () => {
                          if (!(await actions.markUnavailable(r.id))) return
                          toast({ tone: 'danger', title: tr('Marked unavailable'), body: tr('HR and the manager have been notified.') })
                        }}
                      >{tr('Mark unavailable only')}</Button>
                      <Button icon={ShoppingCart} onClick={() => setMode('purchase')}>{tr('Mark unavailable & request purchase')}</Button>
                    </div>
                  </div>
                ))}
            </section>
          )}

          {isIT && r.status === 'unavailable' && (
            <ActionCard title={tr('Create the purchase request')} body={tr('The item is marked unavailable. Request an investment so the workflow can resume.')} action={<Button icon={ShoppingCart} onClick={() => setMode('purchase')}>{tr('Create purchase request')}</Button>} />
          )}
          {isIT && r.status === 'purchase_approved' && (
            <ActionCard title={tr('Waiting for delivery')} body={tr('Ordered from {from}. Record the delivery when it arrives.', { from: r.purchase?.supplier })} action={<Button icon={Truck} onClick={() => setMode('receive')}>{tr('Record delivery')}</Button>} />
          )}
          {isIT && r.status === 'purchase_rejected' && (
            <ActionCard title={tr('Purchase rejected')} body={tr('Check the inventory again or create a new purchase request with a different specification.')} action={<Button variant="outline" onClick={() => actions.retryRequest(r.id)}>{tr('Reopen request')}</Button>} />
          )}
          {isIT && r.status === 'reserved' && item && (
            <ActionCard
              title={tr('Assign to employee')}
              body={tr('{asset} · {item} is reserved. Assign it to {name} to complete this request.', { asset: item.assetId, item: item.name, name: fullName(e) })}
              action={
                <Button
                  icon={UserCheck}
                  onClick={async () => {
                    if (!(await actions.assignEquipment(r.id))) return
                    toast({ tone: 'success', title: tr('Equipment assigned'), body: tr('{asset} assigned to {name}', { asset: item.assetId, name: fullName(e) }) })
                  }}
                >{tr('Assign')}</Button>
              }
            />
          )}
          {canApprove && (
            <ActionCard
              title={tr('Your approval is required')}
              body={tr('{from} for {name}. Onboarding is on hold for this item until you decide.', { from: currency.format(r.purchase!.estimatedCost), name: fullName(e) })}
              action={
                <div className="flex gap-2">
                  <Button variant="outline" icon={ThumbsDown} onClick={() => { setNote(''); setErr({}); setMode('decide-reject') }}>{tr('Reject')}</Button>
                  <Button icon={ThumbsUp} onClick={() => { setNote(''); setErr({}); setMode('decide-approve') }}>{tr('Approve')}</Button>
                </div>
              }
            />
          )}
          {!isIT && !canApprove && r.status !== 'assigned' && (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">{r.status === 'waiting_approval' ? tr('Actions on this request are performed by the approver. You will be notified of any change.') : tr('Actions on this request are performed by IT. You will be notified of any change.')}</p>
          )}
          {item && r.status === 'assigned' && (
            <div className="flex items-center justify-between rounded-2xl border border-success/25 bg-success-soft px-4 py-3">
              <p className="text-[13.5px] font-semibold text-success">
                {item.assetId} · {item.name}{' '}{tr('assigned')}</p>
              <EquipmentStatusBadge status={item.status} />
            </div>
          )}

          <div>
            <h3 className="mb-3 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Request history')}</h3>
            <ol className="relative ml-2 border-l border-line">
              {[...r.history].reverse().map((h, i) => {
                const a = state.employees.find((x) => x.id === h.actorId)
                return (
                  <li key={i} className="relative pb-4 pl-5 last:pb-0">
                    <span className="absolute top-1.5 -left-[5px] size-2.5 rounded-full border-2 border-surface bg-brand" aria-hidden />
                    <p className="text-[13.5px] text-ink">{tr(h.text, h.vars)}</p>
                    <p className="flex items-center gap-1.5 text-[12px] text-ink-3">
                      {a && <Avatar employee={a} size={16} />}
                      {h.actorId === 'system' ? tr('System') : fullName(a)} · {fmtDateTime(h.at)}
                    </p>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      )}

      {mode === 'purchase' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-[13px] text-warning sm:col-span-2">
            {tr('The request will be sent for approval to {name}. The onboarding is placed on hold for this item.', { name: fullName(state.employees.find((x) => x.id === state.onboarding.find((c) => c.id === r.caseId)?.managerId)) })}
          </p>
          <Field label={tr('Estimated cost (EUR)')} required error={err.cost} htmlFor="pr-cost">
            <Input id="pr-cost" inputMode="decimal" value={cost} invalid={!!err.cost} onChange={(ev) => setCost(ev.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          <Field label={tr('Supplier')} required error={err.supplier} htmlFor="pr-supplier">
            <Input id="pr-supplier" value={supplier} invalid={!!err.supplier} onChange={(ev) => setSupplier(ev.target.value)} />
          </Field>
          <Field label={tr('Justification')} required error={err.justification} className="sm:col-span-2" htmlFor="pr-just">
            <Textarea id="pr-just" value={justification} invalid={!!err.justification} onChange={(ev) => setJustification(ev.target.value)} />
          </Field>
        </div>
      )}

      {mode === 'receive' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr('Model received')} required error={err.assetName} htmlFor="rc-name">
            <Input id="rc-name" value={assetName} invalid={!!err.assetName} onChange={(ev) => setAssetName(ev.target.value)} />
          </Field>
          <Field label={tr('Storage location')} htmlFor="rc-loc">
            <Select id="rc-loc" value={loc} onChange={(ev) => setLoc(ev.target.value)}>
              {LOCATIONS.map((l) => (
                <option key={l} value={`${l.split(',')[0]} — IT store`}>
                  {tr('{name} — IT store', { name: l.split(',')[0] })}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-[13px] text-ink-2 sm:col-span-2">{tr('A new asset ID is generated and the item is reserved for {name}.', { name: fullName(e) })}</p>
        </div>
      )}

      {(mode === 'decide-approve' || mode === 'decide-reject') && (
        <div className="grid gap-4">
          <p className="text-[14px] text-ink-2">
            {mode === 'decide-approve' ? tr('Approve') : tr('Reject')}{' '}{tr('purchase request')}{' '}<strong className="text-ink">{r.purchase?.reference}</strong> — {tr(r.spec)}, {currency.format(r.purchase?.estimatedCost ?? 0)}.
          </p>
          {mode === 'decide-approve' && (
            <Field label={tr('Expected delivery')} error={err.delivery} htmlFor="dc-del">
              <Input id="dc-del" type="date" min={todayISO()} value={delivery} invalid={!!err.delivery} onChange={(ev) => setDelivery(ev.target.value)} className="sm:w-56" />
            </Field>
          )}
          <Field label={mode === 'decide-reject' ? tr('Reason (required)') : tr('Note (optional)')} error={err.note} htmlFor="dc-note">
            <Textarea id="dc-note" value={note} invalid={!!err.note} onChange={(ev) => setNote(ev.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  )
}

function ActionCard({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-brand/30 bg-brand-softer p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        <p className="text-[13px] text-ink-2">{body}</p>
      </div>
      {action}
    </section>
  )
}
