import { useState } from 'react'
import { Eraser } from 'lucide-react'
import { tr } from '../../lib/i18n/t'
import { useStore } from '../../lib/store'
import type { Employee, OffboardingCase, RetentionClass } from '../../lib/types'
import { daysFromToday, fmtDate, fullName } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { Button, Card, CardHeader, ConfirmDialog, Field, Input, KeyValue, Select, Textarea, useToast } from '../../components/ui'

export function RetentionFields({ idPrefix, value, reason, error, onChange }: { idPrefix: string; value: RetentionClass; reason: string; error?: string; onChange: (value: RetentionClass, reason: string) => void }) {
  const { state } = useStore()
  const months = state.settings.retentionMonths
  return (
    <>
      <Field label={tr('Retention period')} hint={tr('Personal data is kept this long after the accounts are closed, then anonymised by an administrator.')} className="sm:col-span-2" htmlFor={`${idPrefix}-retention`}>
        <Select id={`${idPrefix}-retention`} value={value} onChange={(e) => onChange(e.target.value as RetentionClass, reason)}>
          <option value="standard">{tr('Standard — {n} months', { n: months.standard })}</option>
          <option value="long">{tr('Long — {n} months', { n: months.long })}</option>
        </Select>
      </Field>
      {value === 'long' && (
        <Field label={tr('Reason for the long period (required)')} required error={error} className="sm:col-span-2" htmlFor={`${idPrefix}-retentionReason`}>
          <Textarea id={`${idPrefix}-retentionReason`} value={reason} maxLength={500} invalid={!!error} onChange={(e) => onChange(value, e.target.value)} />
        </Field>
      )}
    </>
  )
}

/** HR and administrators choose the period; only an administrator anonymises, once it has ended. */
export function RetentionCard({ offboarding: c, employee }: { offboarding: OffboardingCase; employee: Employee }) {
  const { state, actions, role } = useStore()
  const toast = useToast()
  const [dialog, setDialog] = useState<null | 'change' | 'erase'>(null)
  const [period, setPeriod] = useState<RetentionClass>(c.retentionClass)
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const name = fullName(employee)
  const due = !!c.retentionUntil && daysFromToday(c.retentionUntil) <= 0

  const open = (which: 'change' | 'erase') => {
    setPeriod(c.retentionClass)
    setReason(c.retentionReason ?? '')
    setConfirm('')
    setError('')
    setDialog(which)
  }
  const retry = (which: 'change' | 'erase', message: string) => {
    setError(message)
    setTimeout(() => setDialog(which), 0)
  }

  return (
    <Card>
      <CardHeader title={tr('Data retention')} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 px-5 pb-4 sm:px-6">
        <KeyValue label={tr('Retention period')}>{c.retentionClass === 'long' ? tr('Long — {n} months', { n: state.settings.retentionMonths.long }) : tr('Standard — {n} months', { n: state.settings.retentionMonths.standard })}</KeyValue>
        <KeyValue label={tr('Keep until')}>{c.retentionUntil ? fmtDate(c.retentionUntil) : tr('Starts when the accounts are closed')}</KeyValue>
      </dl>
      <div className="flex flex-col gap-3 px-5 pb-6 sm:px-6">
        {c.retentionReason && <p className="text-[12.5px] text-ink-3">{c.retentionReason}</p>}
        {c.anonymizedAt ? (
          <p className="text-[13px] font-semibold text-success">{tr('Anonymised on {date}', { date: fmtDate(c.anonymizedAt) })}</p>
        ) : (
          <>
            {can(role, 'retention.manage') && <Button variant="outline" onClick={() => open('change')}>{tr('Change period')}</Button>}
            {can(role, 'data.anonymize') && due && <Button variant="destructive" icon={Eraser} onClick={() => open('erase')}>{tr('Anonymise the data')}</Button>}
          </>
        )}
      </div>

      <ConfirmDialog
        open={dialog === 'change'}
        onClose={() => setDialog(null)}
        title={tr('Change the retention period?')}
        body={null}
        onConfirm={() => {
          if (period === 'long' && !reason.trim()) return retry('change', tr('Give a reason for the long retention period.'))
          void actions.setRetention(c.id, period, reason.trim()).then((saved) => saved && toast({ tone: 'success', title: tr('Retention period updated') }))
        }}
      >
        <div className="grid gap-4">
          <RetentionFields idPrefix="r" value={period} reason={reason} error={error} onChange={(p, r) => { setPeriod(p); setReason(r); setError('') }} />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'erase'}
        onClose={() => setDialog(null)}
        tone="destructive"
        title={tr('Anonymise this file?')}
        confirmLabel={tr('Anonymise the data')}
        body={tr('Name, contact details, photo, notes and comments of {name} are erased. Dates, department and statistics are kept. This cannot be undone.', { name })}
        onConfirm={() => {
          if (confirm.trim() !== name) return retry('erase', tr('Type the full name exactly to confirm.'))
          void actions.anonymize(c.id, confirm.trim()).then((saved) => saved && toast({ tone: 'success', title: tr('Data anonymised') }))
        }}
      >
        <Field label={tr('Type “{name}” to confirm', { name })} className="mt-4" error={error} required htmlFor="erase-confirm">
          <Input id="erase-confirm" value={confirm} autoComplete="off" invalid={!!error} onChange={(e) => { setConfirm(e.target.value); setError('') }} />
        </Field>
      </ConfirmDialog>
    </Card>
  )
}
