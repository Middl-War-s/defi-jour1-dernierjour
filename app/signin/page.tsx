'use client'

import { Suspense, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { LogIn } from 'lucide-react'
import { FlaktLogo } from '../../components/Logo'
import { Button, Field, Input, PageTitle } from '../../components/ui'
import { LanguageToggle } from '../../lib/i18n'
import { tr } from '../../lib/i18n/t'
import { createClient } from '../../lib/supabase/client'

function SignInForm() {
  const router = useRouter()
  const params = useSearchParams()
  const expired = params.get('expired') === '1'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!email.trim() || !password) return setError(tr('Enter your email and password.'))
    setBusy(true)
    const { error: authError } = await createClient().auth.signInWithPassword({ email: email.trim(), password })
    if (authError) {
      setBusy(false)
      // Same message for unknown email and wrong password.
      return setError(authError.status === 400 || authError.status === 401 ? tr('Wrong email or password.') : tr('Sign-in is unavailable right now. Try again in a moment.'))
    }
    const next = params.get('next')
    router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
    router.refresh()
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 flex flex-col gap-4">
      {expired && !error && (
        <p role="status" className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[13px] text-warning">
          {tr('Your session has expired. Sign in again to continue.')}
        </p>
      )}
      <Field label={tr('Email')} htmlFor="email">
        <Input id="email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} />
      </Field>
      <Field label={tr('Password')} htmlFor="password" error={error || undefined}>
        <Input id="password" type="password" autoComplete="current-password" invalid={!!error} value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
      </Field>
      <Button type="submit" icon={LogIn} disabled={busy} aria-busy={busy || undefined} className="w-full justify-center">
        {tr('Sign in')}
      </Button>
      <p className="text-[12.5px] text-ink-3">{tr('Accounts are created by a System Administrator. There is no self-registration.')}</p>
    </form>
  )
}

export default function SignInPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <PageTitle title={tr('Sign in')} />
      <div className="airflow relative hidden flex-col justify-between overflow-hidden bg-brand-ink p-12 text-white lg:flex">
        <FlaktLogo className="h-9 text-white" />
        <div>
          <p className="mb-4 text-[12px] font-semibold tracking-[0.18em] text-accent-bright uppercase">De jour 1 à Dernier jour</p>
          <h1 className="max-w-md text-[44px] leading-[1.05] font-bold tracking-[-0.025em]">{tr('From the First Day to the Last.')}</h1>
          <p className="mt-5 max-w-md text-[16px] text-white/70">{tr('One workflow for HR, IT and managers — onboarding, equipment, accounts and departures, tracked end to end.')}</p>
        </div>
        <p className="text-[12px] text-white/45">{tr('FläktGroup · Employee lifecycle management')}</p>
      </div>
      <div className="relative flex items-center justify-center bg-canvas px-5 py-12">
        <div className="absolute top-4 right-4">
          <LanguageToggle />
        </div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          {/* On narrow screens the brand panel is hidden: show the full logo and its subline here. */}
          <div className="mb-8 lg:hidden">
            <FlaktLogo className="h-8 text-[#231f20] dark:text-white" />
            <p className="mt-1.5 text-[10.5px] font-semibold tracking-[0.16em] text-ink-3 uppercase">De jour 1 à Dernier jour</p>
          </div>
          <h2 className="text-[26px] font-bold tracking-[-0.02em] text-ink">{tr('Sign in')}</h2>
          <p className="mt-1.5 text-[15px] text-ink-2">{tr('Enter your email and password.')}</p>
          <Suspense>
            <SignInForm />
          </Suspense>
        </motion.div>
      </div>
    </div>
  )
}
