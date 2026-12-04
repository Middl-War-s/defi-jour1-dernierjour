import { directory } from '../../lib/selectors'
import { plural, tr } from '../../lib/i18n/t'
import { useState } from 'react'
import { Link, useParams } from '../../lib/router'
import { ArrowLeft, ArrowRight, Calendar, Laptop, Mail, MapPin, Pencil, Phone, UserMinus, UserPlus } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Department, Employee } from '../../lib/types'
import { DEPARTMENTS, LOCATIONS } from '../../lib/options'
import { fmtDate, fullName } from '../../lib/utils'
import { can, offboardingProgress, onboardingProgress } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, KeyValue, PageTitle, Modal, Progress, Select, useToast } from '../../components/ui'
import { EquipmentStatusBadge } from '../../components/status'
import { NotFound } from '../auth/NotFound'
import { EMP_STATUS } from './EmployeesPage'

export function EmployeeProfilePage() {
  const { id } = useParams()
  const { state, role } = useStore()
  const [editing, setEditing] = useState(false)
  const e = state.employees.find((x) => x.id === id)
  if (!e) return <NotFound title={tr('Employee not found')} />
  const mgr = state.employees.find((x) => x.id === e.managerId)
  const reports = directory(state).filter((x) => x.managerId === e.id && x.status !== 'departed')
  const ob = state.onboarding.find((c) => c.employeeId === e.id)
  const off = state.offboarding.find((c) => c.employeeId === e.id)
  const assets = state.equipment.filter((x) => x.assignedTo === e.id)

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title={fullName(e)} />
      <Link to="/employees" className="inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 hover:text-brand">
        <ArrowLeft className="size-4" aria-hidden />{' '}{tr('Employees')}</Link>
      <Card className="overflow-hidden">
        <div className="airflow h-24 bg-brand-ink" aria-hidden />
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:px-8">
          <Avatar employee={e} size={104} className="-mt-14 ring-4 ring-surface" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">{fullName(e)}</h1>
              <Badge tone={EMP_STATUS[e.status].tone} dot>{tr(EMP_STATUS[e.status].label)}</Badge>
            </div>
            <p className="text-[15px] text-ink-2">
              {tr(e.title)} · {tr(e.department)}
            </p>
          </div>
          {can(role, 'employee.edit') && !e.staff && (
            <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>{tr('Edit profile')}</Button>
          )}
        </div>
      </Card>

      <div className="grid gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={tr('Contact')} />
            <ul className="flex flex-col gap-3 px-6 pb-6 text-[14px]">
              <li className="flex items-center gap-3"><Mail className="size-4 text-ink-3" aria-hidden /><a href={`mailto:${e.email}`} className="text-brand hover:underline">{e.email}</a></li>
              <li className="flex items-center gap-3"><Phone className="size-4 text-ink-3" aria-hidden />{e.phone || '—'}</li>
              <li className="flex items-center gap-3"><MapPin className="size-4 text-ink-3" aria-hidden />{tr(e.location) || '—'}</li>
              <li className="flex items-center gap-3"><Calendar className="size-4 text-ink-3" aria-hidden />{tr('Started')}{' '}{fmtDate(e.startDate)}</li>
            </ul>
          </Card>
          <Card>
            <CardHeader title={tr('Organisation')} />
            <dl className="grid grid-cols-2 gap-5 px-6 pb-5">
              <KeyValue label={tr('Contract')}>{tr(e.employmentType)}</KeyValue>
              <KeyValue label={tr('Department')}>{tr(e.department)}</KeyValue>
            </dl>
            {mgr && (
              <Link to={`/employees/${mgr.id}`} className="mx-3 mb-2 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2">
                <Avatar employee={mgr} size={34} />
                <span>
                  <span className="block text-[12px] text-ink-3">{tr('Manager')}</span>
                  <span className="block text-[14px] font-semibold text-ink">{fullName(mgr)}</span>
                </span>
              </Link>
            )}
            {reports.length > 0 && (
              <div className="border-t border-line px-6 py-4">
                <p className="mb-2 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">{tr('Direct reports · {n}', { n: reports.length })}</p>
                <div className="flex flex-wrap gap-2">
                  {reports.map((r) => (
                    <Link key={r.id} to={`/employees/${r.id}`} title={fullName(r)} className="rounded-full">
                      <Avatar employee={r} size={32} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={tr('Lifecycle')} subtitle={tr('Onboarding and offboarding files')} />
            <div className="flex flex-col gap-3 px-5 pb-6 sm:px-6">
              {!ob && !off && <EmptyState compact icon={UserPlus} title={tr('No lifecycle file')} body={tr('This employee joined before the platform was introduced.')} />}
              {ob && (
                <Link to={`/onboarding/${ob.id}`} className="group flex items-center gap-4 rounded-xl border border-line p-4 hover:bg-surface-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-info-soft text-info"><UserPlus className="size-[18px]" aria-hidden /></span>
                  <div className="flex-1">
                    <p className="text-[14px] font-semibold text-ink">{tr('Onboarding')}</p>
                    <Progress value={onboardingProgress(state, ob.id).pct} size="sm" className="mt-2" label={tr('Onboarding progress')} />
                  </div>
                  <span className="text-[13px] font-semibold text-ink tabular">{onboardingProgress(state, ob.id).pct}%</span>
                  <ArrowRight className="size-4 text-ink-3 group-hover:text-brand" aria-hidden />
                </Link>
              )}
              {off && (
                <Link to={`/offboarding/${off.id}`} className="group flex items-center gap-4 rounded-xl border border-line p-4 hover:bg-surface-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-danger-soft text-danger"><UserMinus className="size-[18px]" aria-hidden /></span>
                  <div className="flex-1">
                    <p className="text-[14px] font-semibold text-ink">{tr('Offboarding · last day {date}', { date: off.departureDate })}</p>
                    <Progress value={offboardingProgress(off)} size="sm" className="mt-2" tone={off.completedAt ? 'success' : 'brand'} label={tr('Offboarding progress')} />
                  </div>
                  <span className="text-[13px] font-semibold text-ink tabular">{offboardingProgress(off)}%</span>
                  <ArrowRight className="size-4 text-ink-3 group-hover:text-brand" aria-hidden />
                </Link>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title={tr('Assigned equipment')} subtitle={plural(assets.length, '{n} asset', '{n} assets')} />
            {assets.length === 0 ? (
              <EmptyState compact icon={Laptop} title={tr('No equipment assigned')} />
            ) : (
              <ul className="border-t border-line">
                {assets.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 border-b border-line/70 px-6 py-3 last:border-0">
                    <Laptop className="size-4 text-ink-3" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-ink">{a.name}</span>
                      <span className="block font-mono text-[12px] text-ink-3">{a.assetId}</span>
                    </span>
                    <EquipmentStatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <EditEmployeeModal employee={e} open={editing} onClose={() => setEditing(false)} />
    </div>
  )
}

function EditEmployeeModal({ employee, open, onClose }: { employee: Employee; open: boolean; onClose: () => void }) {
  const { actions } = useStore()
  const toast = useToast()
  const [f, setF] = useState({ title: employee.title, department: employee.department, phone: employee.phone, location: employee.location })
  const [err, setErr] = useState<Record<string, string>>({})
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Edit {name}', { name: fullName(employee) })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button
            onClick={async () => {
              const e: Record<string, string> = {}
              if (f.title.trim().length < 2) e.title = tr('Enter the job title.')
              if (f.phone && !/^\+?[\d\s().-]{8,20}$/.test(f.phone.trim())) e.phone = tr('Enter a valid phone number.')
              setErr(e)
              if (Object.keys(e).length) return
              const next = { ...f, title: f.title.trim(), phone: f.phone.trim() }
              // only send what was edited: legacy values shown translated must not be rewritten
              const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== employee[k as keyof typeof next]))
              if (Object.keys(patch).length && !(await actions.updateEmployee(employee.id, patch))) return
              toast({ tone: 'success', title: tr('Profile updated') })
              onClose()
            }}
          >{tr('Save changes')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Job title')} required error={err.title} htmlFor="ed-title">
          <Input id="ed-title" value={f.title} invalid={!!err.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label={tr('Department')} htmlFor="ed-dept">
          <Select id="ed-dept" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value as Department })}>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{tr(d)}</option>)}
          </Select>
        </Field>
        <Field label={tr('Phone')} error={err.phone} htmlFor="ed-phone">
          <Input id="ed-phone" value={f.phone} invalid={!!err.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label={tr('Location')} htmlFor="ed-loc">
          <Select id="ed-loc" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })}>
            {!LOCATIONS.includes(f.location) && <option value={f.location}>{f.location || '—'}</option>}
            {LOCATIONS.map((d) => <option key={d} value={d}>{tr(d)}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}
