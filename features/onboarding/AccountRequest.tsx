import { useState } from 'react'
import { MailPlus, Send, ThumbsDown, ThumbsUp } from 'lucide-react'
import { tr } from '../../lib/i18n/t'
import { useStore } from '../../lib/store'
import type { Employee, OnboardingCase } from '../../lib/types'
import { fullName } from '../../lib/utils'
import { can } from '../../lib/workflow'
import { Button, ConfirmDialog, Field, Textarea, useToast } from '../../components/ui'

/** IT asks for the account, an administrator approves or refuses. The server enforces both. */
export function AccountRequestPanel({ onboarding: c, employee }: { onboarding: OnboardingCase; employee: Employee }) {
  const { state, actions, role, me } = useStore()
  const toast = useToast()
  const [decision, setDecision] = useState<null | 'approve' | 'refuse'>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const r = c.accountRequest

  const send = async () => {
    const sent = await actions.sendAccess(employee.id)
    if (sent) toast({ tone: 'success', title: tr('Access e-mailed to the employee'), body: sent.test ? tr('Test mode: the message went to the test mailbox.') : undefined })
  }

  if (c.accountStatus === 'created' && role === 'admin') {
    return (
      <>
        {employee.invitedAt && <p className="text-[12.5px] text-ink-3">{tr('Access sent on {date}', { date: employee.invitedAt.slice(0, 10) })}</p>}
        <Button variant="outline" icon={MailPlus} onClick={() => void send()}>{employee.invitedAt ? tr('Send a new link') : tr('Send access to the employee')}</Button>
      </>
    )
  }
  if (c.accountStatus !== 'pending') return null
  const pending = r?.status === 'pending'
  const mine = r?.requestedBy === me.id
  const decide = (d: 'approve' | 'refuse') => {
    setNote('')
    setError('')
    setDecision(d)
  }

  return (
    <>
      {r?.status === 'refused' && <p className="text-[13px] font-semibold text-danger">{tr('Refused — {note}', { note: r.note ?? '' })}</p>}
      {pending && (
        <p className="text-[13px] font-semibold text-warning">
          {tr('Account request awaiting approval')} · {tr('Requested by {name}', { name: fullName(state.employees.find((x) => x.id === r.requestedBy)) })}
        </p>
      )}
      {pending && !c.pausedAt && can(role, 'account.approve') &&
        (mine ? (
          <>
            <p className="text-[12.5px] text-ink-3">{tr('Waiting for another administrator: you cannot approve your own request.')}</p>
            <Button variant="outline" icon={ThumbsDown} onClick={() => decide('refuse')}>{tr('Withdraw the request')}</Button>
          </>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" icon={ThumbsDown} onClick={() => decide('refuse')}>{tr('Refuse')}</Button>
            <Button icon={ThumbsUp} onClick={() => decide('approve')}>{tr('Approve')}</Button>
          </div>
        ))}
      {!pending && !c.pausedAt && !c.completedAt && can(role, 'account.manage') && (
        <Button icon={Send} onClick={() => void actions.requestAccount(c.id).then((saved) => saved && toast({ tone: 'success', title: tr('Account request sent'), body: tr('An administrator has been notified.') }))}>
          {tr('Request account creation')}
        </Button>
      )}

      <ConfirmDialog
        open={decision !== null}
        onClose={() => setDecision(null)}
        title={decision === 'refuse' ? tr('Refuse the account request?') : tr('Approve the account request?')}
        tone={decision === 'refuse' ? 'destructive' : 'primary'}
        confirmLabel={decision === 'refuse' ? tr('Refuse') : tr('Approve')}
        body={decision === 'refuse' ? tr('The IT team will be notified with your reason.') : tr('The directory identity and mailbox of {name} will be recorded as created. This app does not create them in an external system.', { name: fullName(employee) })}
        onConfirm={() => {
          if (!r) return
          if (decision === 'refuse' && !note.trim()) {
            setError(tr('Please give a reason for the rejection.'))
            setTimeout(() => setDecision('refuse'), 0)
            return
          }
          const approve = decision === 'approve'
          void actions.decideAccountRequest(r.id, approve, note.trim()).then(async (saved) => {
            if (!saved) return
            toast(approve ? { tone: 'success', title: tr('Account request approved') } : { tone: 'danger', title: tr('Account request refused') })
            if (approve) await send()
          })
        }}
      >
        <Field label={decision === 'refuse' ? tr('Reason (required)') : tr('Note (optional)')} className="mt-4" error={error} htmlFor="account-note" required={decision === 'refuse'}>
          <Textarea id="account-note" value={note} maxLength={500} invalid={!!error} onChange={(e) => { setNote(e.target.value); setError('') }} />
        </Field>
      </ConfirmDialog>
    </>
  )
}

export function PauseDialog({ open, onClose, onboarding }: { open: boolean; onClose: () => void; onboarding: OnboardingCase }) {
  const { actions } = useStore()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [reopen, setReopen] = useState(false)

  return (
    <ConfirmDialog
      open={open || reopen}
      onClose={() => { setReopen(false); onClose() }}
      title={tr('Pause this onboarding?')}
      confirmLabel={tr('Pause')}
      body={tr('Tasks and account requests are frozen until the onboarding is resumed.')}
      onConfirm={() => {
        if (!reason.trim()) {
          setError(tr('Give a reason for the pause.'))
          setTimeout(() => setReopen(true), 0)
          return
        }
        void actions.pauseOnboarding(onboarding.id, reason.trim()).then((saved) => {
          if (!saved) return
          setReason('')
          toast({ tone: 'info', title: tr('Onboarding paused') })
        })
      }}
    >
      <Field label={tr('Reason for the pause (required)')} className="mt-4" error={error} htmlFor="pause-reason" required>
        <Textarea id="pause-reason" value={reason} maxLength={500} invalid={!!error} onChange={(e) => { setReason(e.target.value); setError('') }} />
      </Field>
    </ConfirmDialog>
  )
}
