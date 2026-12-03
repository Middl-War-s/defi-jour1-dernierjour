import { tr } from '../../lib/i18n/t'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '../../lib/router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Briefcase, Camera, Check, Laptop, Lock, Send, Trash2, User, ClipboardCheck } from 'lucide-react'
import { useStore, type NewEmployeeForm } from '../../lib/store'
import { DEPARTMENTS, EMPLOYMENT_TYPES, LOCATIONS, PERMISSION_OPTIONS, SOFTWARE_OPTIONS } from '../../lib/options'
import type { Department, EmploymentType, EquipmentCategory, ITRequirements } from '../../lib/types'
import { addDays, cn, fmtDate, fullName, todayISO } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, Field, Input, PageHeader, Select, Switch, Textarea, useToast } from '../../components/ui'

const STEPS = [
  { title: 'Personal information', icon: User },
  { title: 'Employment', icon: Briefcase },
  { title: 'IT requirements', icon: Laptop },
  { title: 'Review & submit', icon: ClipboardCheck },
]

const EQUIPMENT: EquipmentCategory[] = ['Monitor', 'Keyboard', 'Headset', 'Phone', 'Docking station', 'Badge']

type Errors = Partial<Record<string, string>>

export function NewOnboardingPage() {
  const { state, actions, role } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [errors, setErrors] = useState<Errors>({})
  const [confirmed, setConfirmed] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  const [f, setF] = useState<Omit<NewEmployeeForm, 'it'>>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    photo: undefined,
    title: '',
    department: '' as Department,
    employmentType: 'Permanent (CDI)',
    startDate: addDays(todayISO(), 21),
    managerId: '',
    location: '',
  })
  const [it, setIt] = useState<ITRequirements>({
    laptop: true,
    laptopProfile: 'Standard',
    emailAccount: true,
    software: ['Microsoft 365', 'Microsoft Teams'],
    equipment: ['Monitor', 'Headset'],
    permissions: [],
    notes: '',
  })

  if (!can(role, 'onboarding.create')) {
    return (
      <Card className="mx-auto mt-6 max-w-lg">
        <EmptyState icon={Lock} title={tr('Only HR and Admin can create employee requests')} body={tr('Ask HR or a System Administrator to create the request.')} action={<Button variant="outline" onClick={() => navigate('/onboarding')}>{tr('Back to onboarding')}</Button>} />
      </Card>
    )
  }

  const managers = state.employees.filter((e) => e.staff === 'manager' || e.staff === 'admin')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((p) => ({ ...p, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const validate = (s: number): Errors => {
    const e: Errors = {}
    if (s === 0) {
      if (f.firstName.trim().length < 2) e.firstName = tr('Enter the first name (at least 2 characters).')
      if (f.lastName.trim().length < 2) e.lastName = tr('Enter the last name (at least 2 characters).')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = tr('Enter a valid email address, e.g. name@example.com.')
      else if (state.employees.some((x) => x.email.toLowerCase() === f.email.trim().toLowerCase())) e.email = tr('An employee with this email already exists.')
      if (f.phone.trim() && !/^\+?[\d\s().-]{8,20}$/.test(f.phone.trim())) e.phone = tr('Use digits and an optional leading +, e.g. +33 6 12 34 56 78.')
    }
    if (s === 1) {
      if (f.title.trim().length < 2) e.title = tr('Enter the job title.')
      if (!f.department) e.department = tr('Select a department.')
      if (!f.startDate) e.startDate = tr('Choose a start date.')
      else if (f.startDate < todayISO()) e.startDate = tr('The start date cannot be in the past.')
      if (!f.managerId) e.managerId = tr('Select the manager.')
      if (!f.location) e.location = tr('Select a work location.')
    }
    if (s === 3 && !confirmed) e.confirm = tr('Please confirm the information before submitting.')
    return e
  }

  const next = () => {
    const e = validate(step)
    setErrors(e)
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0]
      document.getElementById(`f-${first}`)?.focus()
      return
    }
    setDir(1)
    setStep((s) => s + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const back = () => {
    setDir(-1)
    setStep((s) => s - 1)
  }
  const submit = async () => {
    if (sending.current) return
    const e = validate(3)
    setErrors(e)
    if (Object.keys(e).length) return
    sending.current = true
    setBusy(true)
    const id = await actions.createOnboarding({ ...f, it })
    sending.current = false
    setBusy(false)
    if (!id) return
    toast({ tone: 'success', title: tr('Onboarding request created'), body: tr('{name} — 22 tasks generated and IT has been notified.', { name: `${f.firstName} ${f.lastName}` }) })
    navigate(`/onboarding/${id}`)
  }

  const onPhoto = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setErrors((e) => ({ ...e, photo: tr('Choose an image file (JPG, PNG or WebP).') }))
    if (file.size > 2 * 1024 * 1024) return setErrors((e) => ({ ...e, photo: tr('The photo must be smaller than 2 MB.') }))
    const reader = new FileReader()
    reader.onload = () => {
      // Downscale before upload
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        const size = 160
        c.width = size
        c.height = size
        const ctx = c.getContext('2d')!
        const s = Math.min(img.width, img.height)
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size)
        set('photo', c.toDataURL('image/jpeg', 0.82))
        setErrors((e) => ({ ...e, photo: undefined }))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  }

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const preview = { ...f, hue: 210, id: 'preview', status: 'onboarding' as const, firstName: f.firstName || tr('New'), lastName: f.lastName || tr('Employee') }
  const manager = state.employees.find((e) => e.id === f.managerId)

  return (
    <div className="mx-auto max-w-4xl">
      <button type="button" onClick={() => navigate('/onboarding')} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 hover:text-brand">
        <ArrowLeft className="size-4" aria-hidden />{' '}{tr('Onboarding')}</button>
      <PageHeader title={tr('Create employee request')} subtitle={tr('HR starts the journey here. The workflow generates the onboarding plan and notifies IT and the manager.')} />

      {/* Stepper */}
      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label={tr('Form progress')}>
        {STEPS.map((s, i) => {
          const done = i < step
          const active = i === step
          const Icon = s.icon
          return (
            <li key={s.title} aria-current={active ? 'step' : undefined} className="flex flex-col gap-2">
              <div className="h-1 overflow-hidden rounded-full bg-surface-3">
                <motion.div className="h-full bg-brand" initial={false} animate={{ width: done ? '100%' : active ? '50%' : '0%' }} transition={{ duration: 0.4 }} />
              </div>
              <div className={cn('flex items-center gap-2 text-[13px] font-semibold', active ? 'text-ink' : done ? 'text-brand' : 'text-ink-3')}>
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-brand text-white dark:text-[#0e1418]' : active ? 'bg-brand-soft text-brand' : 'bg-surface-3')}>
                  {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
                </span>
                <span className="hidden sm:inline">{tr(s.title)}</span>
                <span className="sr-only sm:hidden">{tr(s.title)}</span>
              </div>
            </li>
          )
        })}
      </ol>

      <Card className="overflow-hidden">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (step < 3) next()
            else submit()
          }}
        >
          <div className="p-5 sm:p-8">
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div key={step} custom={dir} initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
                <h2 className="mb-1 text-[19px] font-semibold text-ink">
                  {tr('Step {n}', { n: step + 1 })} — {tr(STEPS[step].title)}
                </h2>
                <p className="mb-6 text-[13.5px] text-ink-2">{tr('Fields marked * are required.')}</p>

                {step === 0 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="flex items-center gap-4 sm:col-span-2">
                      <Avatar employee={preview} size={72} />
                      <div>
                        <p className="text-[13px] font-semibold text-ink">{tr('Employee photo')}</p>
                        <p className="text-[12.5px] text-ink-3">{tr('Optional · JPG, PNG or WebP, max 2 MB')}</p>
                        <div className="mt-2 flex gap-2">
                          <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="f-photo" onChange={(e) => onPhoto(e.target.files?.[0])} />
                          <Button size="sm" variant="outline" icon={Camera} onClick={() => fileRef.current?.click()}>
                            {f.photo ? tr('Change photo') : tr('Upload photo')}
                          </Button>
                          {f.photo && (
                            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => set('photo', undefined)}>{tr('Remove')}</Button>
                          )}
                        </div>
                        {errors.photo && <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.photo}</p>}
                      </div>
                    </div>
                    <Field label={tr('First name')} required error={errors.firstName} htmlFor="f-firstName">
                      <Input id="f-firstName" autoComplete="off" value={f.firstName} invalid={!!errors.firstName} aria-describedby={errors.firstName ? 'f-firstName-error' : undefined} onChange={(e) => set('firstName', e.target.value)} />
                    </Field>
                    <Field label={tr('Last name')} required error={errors.lastName} htmlFor="f-lastName">
                      <Input id="f-lastName" autoComplete="off" value={f.lastName} invalid={!!errors.lastName} aria-describedby={errors.lastName ? 'f-lastName-error' : undefined} onChange={(e) => set('lastName', e.target.value)} />
                    </Field>
                    <Field label={tr('Personal email')} required error={errors.email} hint={tr('Used to send pre-boarding information.')} htmlFor="f-email">
                      <Input id="f-email" type="email" autoComplete="off" value={f.email} invalid={!!errors.email} aria-describedby={errors.email ? 'f-email-error' : 'f-email-hint'} onChange={(e) => set('email', e.target.value)} placeholder="firstname.lastname@example.com" />
                    </Field>
                    <Field label={tr('Phone')} error={errors.phone} hint={tr('Optional')} htmlFor="f-phone">
                      <Input id="f-phone" type="tel" value={f.phone} invalid={!!errors.phone} aria-describedby={errors.phone ? 'f-phone-error' : 'f-phone-hint'} onChange={(e) => set('phone', e.target.value)} placeholder="+33 6 12 34 56 78" />
                    </Field>
                  </div>
                )}

                {step === 1 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={tr('Job title')} required error={errors.title} htmlFor="f-title">
                      <Input id="f-title" value={f.title} invalid={!!errors.title} onChange={(e) => set('title', e.target.value)} placeholder={tr('e.g. Frontend Developer')} />
                    </Field>
                    <Field label={tr('Department')} required error={errors.department} htmlFor="f-department">
                      <Select id="f-department" value={f.department} invalid={!!errors.department} onChange={(e) => set('department', e.target.value as Department)}>
                        <option value="">{tr('Select a department')}</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>{tr(d)}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={tr('Employment type')} required htmlFor="f-employmentType">
                      <Select id="f-employmentType" value={f.employmentType} onChange={(e) => set('employmentType', e.target.value as EmploymentType)}>
                        {EMPLOYMENT_TYPES.map((d) => (
                          <option key={d} value={d}>{tr(d)}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={tr('Start date')} required error={errors.startDate} hint={tr('Pre-onboarding tasks are scheduled from this date.')} htmlFor="f-startDate">
                      <Input id="f-startDate" type="date" min={todayISO()} value={f.startDate} invalid={!!errors.startDate} onChange={(e) => set('startDate', e.target.value)} />
                    </Field>
                    <Field label={tr('Manager')} required error={errors.managerId} htmlFor="f-managerId">
                      <Select id="f-managerId" value={f.managerId} invalid={!!errors.managerId} onChange={(e) => set('managerId', e.target.value)}>
                        <option value="">{tr('Select a manager')}</option>
                        {managers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {fullName(m)} — {tr(m.title)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={tr('Location')} required error={errors.location} htmlFor="f-location">
                      <Select id="f-location" value={f.location} invalid={!!errors.location} onChange={(e) => set('location', e.target.value)}>
                        <option value="">{tr('Select a site')}</option>
                        {LOCATIONS.map((l) => (
                          <option key={l} value={l}>{tr(l)}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                )}

                {step === 2 && (
                  <div className="flex flex-col gap-6">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <ToggleRow title={tr('Laptop required')} desc={tr('IT checks the inventory before ordering.')} checked={it.laptop} onChange={(v) => setIt({ ...it, laptop: v })} />
                      <ToggleRow title={tr('Email account required')} desc={tr('Mailbox and directory identity, created by IT.')} checked={it.emailAccount} onChange={(v) => setIt({ ...it, emailAccount: v })} />
                    </div>
                    {it.laptop && (
                      <Field label={tr('Laptop profile')} htmlFor="f-profile">
                        <Select id="f-profile" value={it.laptopProfile} onChange={(e) => setIt({ ...it, laptopProfile: e.target.value as ITRequirements['laptopProfile'] })} className="sm:w-80">
                          <option value="Standard">{tr('Standard')}</option>
                          <option value="Developer">{tr('Developer')}</option>
                          <option value="Engineering workstation">{tr('Engineering workstation')}</option>
                        </Select>
                      </Field>
                    )}
                    <Group title={tr('Required equipment')}>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {EQUIPMENT.map((cat) => (
                          <Checkbox key={cat} label={tr(cat)} checked={it.equipment.includes(cat)} onChange={() => setIt({ ...it, equipment: toggle(it.equipment, cat) })} />
                        ))}
                      </div>
                    </Group>
                    <Group title={tr('Software access')}>
                      <Chips options={SOFTWARE_OPTIONS} value={it.software} onToggle={(v) => setIt({ ...it, software: toggle(it.software, v) })} />
                    </Group>
                    <Group title={tr('Additional access permissions')}>
                      <Chips options={PERMISSION_OPTIONS} value={it.permissions} onToggle={(v) => setIt({ ...it, permissions: toggle(it.permissions, v) })} />
                    </Group>
                    <Field label={tr('Notes for IT')} hint={tr('Optional')} htmlFor="f-notes">
                      <Textarea id="f-notes" value={it.notes} onChange={(e) => setIt({ ...it, notes: e.target.value })} placeholder={tr('e.g. Left-handed mouse, needs a second monitor')} />
                    </Field>
                  </div>
                )}

                {step === 3 && (
                  <div className="flex flex-col gap-5">
                    <div className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
                      <Avatar employee={preview} size={56} />
                      <div>
                        <p className="text-[17px] font-semibold text-ink">{fullName(f)}</p>
                        <p className="text-[13.5px] text-ink-2">
                          {f.title} · {tr(f.department)}
                        </p>
                      </div>
                    </div>
                    <ReviewSection title={tr('Personal information')} onEdit={() => { setDir(-1); setStep(0) }} rows={[[tr('Email'), f.email], [tr('Phone'), f.phone || '—'], [tr('Photo'), f.photo ? tr('Uploaded') : tr('Not provided')]]} />
                    <ReviewSection title={tr('Employment')} onEdit={() => { setDir(-1); setStep(1) }} rows={[[tr('Employment type'), tr(f.employmentType)], [tr('Start date'), fmtDate(f.startDate)], [tr('Manager'), fullName(manager)], [tr('Location'), tr(f.location)]]} />
                    <ReviewSection
                      title={tr('IT requirements')}
                      onEdit={() => { setDir(-1); setStep(2) }}
                      rows={[
                        [tr('Laptop'), it.laptop ? tr('{profile} laptop', { profile: it.laptopProfile }) : tr('Not required')],
                        [tr('Email account'), it.emailAccount ? tr('Required') : tr('Not required')],
                        [tr('Equipment'), it.equipment.map((x) => tr(x)).join(', ') || tr('None')],
                        [tr('Software'), it.software.map((x) => tr(x)).join(', ') || tr('None')],
                        [tr('Permissions'), it.permissions.map((x) => tr(x)).join(', ') || tr('None')],
                      ]}
                    />
                    <div className="rounded-xl border border-info/25 bg-info-soft px-4 py-3 text-[13px] text-info">
                      {tr('On submit, the system creates the employee record, generates the 6-stage onboarding plan (22 tasks), opens {n} equipment request(s) for IT, and notifies IT and the manager. No email or account is created automatically.', { n: (it.laptop ? 1 : 0) + it.equipment.length })}
                    </div>
                    <Checkbox label={tr('I confirm this information is correct')} description={tr('HR is responsible for the accuracy of the employee record.')} checked={confirmed} onChange={(v) => { setConfirmed(v); setErrors((e) => ({ ...e, confirm: undefined })) }} />
                    {errors.confirm && <p role="alert" className="-mt-3 text-[12.5px] font-medium text-danger">{errors.confirm}</p>}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-4 sm:px-8">
            {step > 0 ? (
              <Button variant="outline" icon={ArrowLeft} onClick={back}>{tr('Back')}</Button>
            ) : (
              <Button variant="ghost" onClick={() => navigate('/onboarding')}>{tr('Cancel')}</Button>
            )}
            <span className="hidden text-[12.5px] text-ink-3 sm:block">{tr('Step {n} of 4', { n: step + 1 })}</span>
            {step < 3 ? (
              <Button type="submit" iconRight={ArrowRight}>{tr('Continue')}</Button>
            ) : (
              <Button type="submit" icon={Send} disabled={busy} aria-busy={busy || undefined}>{tr('Submit request')}</Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  )
}

function ToggleRow({ title, desc, checked, onChange }: { title: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors', checked ? 'border-brand/40 bg-brand-softer' : 'border-line')}>
      <div>
        <p className="text-[14px] font-semibold text-ink">{title}</p>
        <p className="text-[12.5px] text-ink-2">{desc}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  )
}

function Chips({ options, value, onToggle }: { options: string[]; value: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o)
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(o)}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors', on ? 'border-brand bg-brand-soft text-brand-strong' : 'border-line-strong text-ink-2 hover:border-ink-3')}
          >
            {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
            {tr(o)}
          </button>
        )
      })}
    </div>
  )
}

function ReviewSection({ title, rows, onEdit }: { title: string; rows: [string, string][]; onEdit: () => void }) {
  return (
    <section className="rounded-2xl border border-line">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        <Button size="sm" variant="ghost" onClick={onEdit}>{tr('Edit')}</Button>
      </div>
      <dl className="divide-y divide-line/70">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[140px_1fr] gap-3 px-4 py-2.5 text-[13.5px] sm:grid-cols-[180px_1fr]">
            <dt className="text-ink-3">{k}</dt>
            <dd className="font-medium break-words text-ink">{v || <Badge>—</Badge>}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
