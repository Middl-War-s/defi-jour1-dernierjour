'use client'

// The only screen of a new employee: their own arrival, read through my_onboarding().
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { FlaktLogo } from '../../components/Logo'
import { Badge, Button, Card, CardHeader, KeyValue, PageTitle, ProgressRing, Skeleton } from '../../components/ui'
import { LanguageToggle } from '../../lib/i18n'
import { tr } from '../../lib/i18n/t'
import { createClient } from '../../lib/supabase/client'
import { fmtDate, pct } from '../../lib/utils'

export interface MyOnboarding {
  firstName: string
  lastName: string
  title: string | null
  department: string
  location: string | null
  startDate: string
  identifier: string
  workEmail: string | null
  software: string[]
  equipment: { item: string; ready: boolean }[]
  permissions: string[]
  contacts: { role: string; name: string; email: string }[]
  status: 'in_progress' | 'paused' | 'completed'
  done: number
  total: number
  steps: { id: string; title: string; description: string; done: boolean }[]
}

export function EmployeeSpace({ fallback, onSignOut }: { fallback: ReactNode; onSignOut: () => void }) {
  const [data, setData] = useState<MyOnboarding | null | undefined>(undefined)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const r = await createClient().rpc('my_onboarding')
    if (r.error) {
      setError(tr('The data could not be loaded'))
      return setData((d) => d ?? null)
    }
    setError('')
    setData(r.data as MyOnboarding | null)
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), 60_000)
    return () => window.clearInterval(timer)
  }, [load])

  const toggle = async (id: string, done: boolean) => {
    const r = await createClient().rpc('set_my_step', { p_step: id, p_done: done })
    if (r.error) return setError(tr('The action could not be completed'))
    await load()
  }

  if (data === undefined) return <main className="mx-auto max-w-3xl px-4 pt-16" aria-busy="true"><Skeleton className="h-64 w-full" /></main>
  if (data === null) return <>{fallback}</>

  const steps = data.steps.filter((s) => s.done).length
  return (
    <div className="min-h-dvh bg-canvas">
      <PageTitle title={tr('My arrival')} />
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-8">
        <FlaktLogo className="h-7 text-[#231f20] dark:text-white" />
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Button variant="outline" icon={LogOut} onClick={onSignOut}>{tr('Sign out')}</Button>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-bold tracking-[-0.02em] text-ink">{tr('Welcome, {name}', { name: data.firstName })}</h1>
            <p className="mt-1 text-[14px] text-ink-2">{data.title ? `${tr(data.title)} · ` : ''}{tr(data.department)} · {tr('Starts on {date}', { date: data.startDate })}</p>
            <div className="mt-2">
              <Badge tone={data.status === 'completed' ? 'success' : data.status === 'paused' ? 'warning' : 'info'}>{tr(data.status === 'completed' ? 'Validated' : data.status === 'paused' ? 'Paused' : 'In progress')}</Badge>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ProgressRing value={pct(data.done, data.total)} size={58} stroke={5} />
            <p className="text-[12.5px] text-ink-3">{tr('Preparation by your teams')}<br />{tr('{done}/{total} tasks', { done: data.done, total: data.total })}</p>
          </div>
        </div>

        <Card>
          <CardHeader title={tr('Your next steps')} subtitle={tr('{from}/{n} completed', { from: steps, n: data.steps.length })} />
          <ul className="border-t border-line">
            {data.steps.map((s) => (
              <li key={s.id} className="border-b border-line/70 last:border-0">
                <label className="flex cursor-pointer gap-3 px-5 py-3.5 sm:px-6">
                  <input type="checkbox" checked={s.done} onChange={(e) => void toggle(s.id, e.target.checked)} className="mt-1 size-4 shrink-0 accent-[var(--brand)]" />
                  <span>
                    <span className="block text-[14px] font-semibold text-ink">{tr(s.title)}</span>
                    <span className="block text-[12.5px] text-ink-3">{tr(s.description)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title={tr('Your access')} />
          <dl className="grid gap-5 px-5 pb-6 sm:grid-cols-2 sm:px-6">
            <KeyValue label={tr('Sign-in identifier')}>{data.identifier}</KeyValue>
            <KeyValue label={tr('Work e-mail')}>{data.workEmail ?? '—'}</KeyValue>
            <KeyValue label={tr('Software')}>{data.software.map((x) => tr(x)).join(', ') || '—'}</KeyValue>
            <KeyValue label={tr('Permissions')}>{data.permissions.map((x) => tr(x)).join(', ') || '—'}</KeyValue>
            <KeyValue label={tr('Start date')}>{fmtDate(data.startDate)}</KeyValue>
            <KeyValue label={tr('Location')}>{data.location ? tr(data.location) : '—'}</KeyValue>
          </dl>
        </Card>

        {data.equipment.length > 0 && (
          <Card>
            <CardHeader title={tr('Your equipment')} />
            <ul className="border-t border-line">
              {data.equipment.map((x, i) => (
                <li key={i} className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3 text-[14px] text-ink last:border-0 sm:px-6">
                  {tr(x.item)}
                  <Badge tone={x.ready ? 'success' : 'neutral'}>{tr(x.ready ? 'Ready' : 'In preparation')}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card>
          <CardHeader title={tr('Your contacts')} />
          <ul className="border-t border-line">
            {data.contacts.map((c) => (
              <li key={c.role} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-5 py-3 last:border-0 sm:px-6">
                <span className="text-[14px] font-semibold text-ink">{c.name} <span className="font-normal text-ink-3">· {tr(c.role)}</span></span>
                <a href={`mailto:${c.email}`} className="text-[13px] text-brand underline">{c.email}</a>
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </div>
  )
}
