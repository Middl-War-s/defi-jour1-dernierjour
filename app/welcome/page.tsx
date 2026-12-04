'use client'

// A new employee (or one asking for a new link) chooses a password. The one-time token is
// only used when the form is submitted, so e-mail scanners that open links do not consume it.
import { useRef, useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { FlaktLogo } from '../../components/Logo'
import { Button, Card, Field, Input, PageTitle } from '../../components/ui'
import { LanguageToggle } from '../../lib/i18n'
import { tr } from '../../lib/i18n/t'
import { createClient } from '../../lib/supabase/client'

const MIN = 10

export default function WelcomePage() {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const verified = useRef(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < MIN) return setError(tr('Use at least {n} characters.', { n: MIN }))
    if (password !== again) return setError(tr('The two passwords differ.'))
    setBusy(true)
    const supabase = createClient()
    if (!verified.current) {
      const params = new URLSearchParams(window.location.hash.slice(1))
      const token = params.get('token_hash')
      const type = params.get('type') === 'recovery' ? 'recovery' : 'invite'
      const { error: linkError } = token ? await supabase.auth.verifyOtp({ token_hash: token, type }) : { error: new Error('no token') }
      if (linkError) {
        setBusy(false)
        return setError(tr('This link is invalid or has expired. Ask an administrator to send it again.'))
      }
      verified.current = true
      window.history.replaceState(null, '', window.location.pathname)
    }
    const { error: saveError } = await supabase.auth.updateUser({ password })
    if (saveError) {
      setBusy(false)
      return setError(tr('The password was refused. Choose a longer or less common one.'))
    }
    window.location.assign('/')
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <PageTitle title={tr('Choose your password')} />
      <div className="absolute top-4 right-4">
        <LanguageToggle />
      </div>
      <Card className="w-full max-w-md p-6 sm:p-8">
        <FlaktLogo className="h-8 text-[#231f20] dark:text-white" />
        <h1 className="mt-6 text-[24px] font-bold tracking-[-0.02em] text-ink">{tr('Choose your password')}</h1>
        <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-4">
          <Field label={tr('New password')} hint={tr('Use at least {n} characters.', { n: MIN })} required htmlFor="new-password">
            <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
          </Field>
          <Field label={tr('Repeat the password')} required error={error || undefined} htmlFor="again-password">
            <Input id="again-password" type="password" autoComplete="new-password" invalid={!!error} value={again} onChange={(e) => { setAgain(e.target.value); setError('') }} />
          </Field>
          <Button type="submit" icon={KeyRound} disabled={busy} aria-busy={busy || undefined} className="w-full justify-center">{tr('Save and sign in')}</Button>
        </form>
      </Card>
    </main>
  )
}
