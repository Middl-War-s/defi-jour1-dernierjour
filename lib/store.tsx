'use client'

// The data layer: reads go through row-level security, every change is a server function.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CloudOff, Lock } from 'lucide-react'
import { Button, Card, EmptyState, Skeleton, useToast } from '../components/ui'
import { createClient } from './supabase/client'
import { DataError, loadDatabase, PHOTO_BUCKET, signPhotos, toDataError } from './data/load'
import { fromRole, toRole, toState } from './data/mappers'
import { EmployeeSpace } from '../features/portal/EmployeeSpace'
import { tr } from './i18n/t'
import type {
  AccessItem,
  AppState,
  DepartureReason,
  Department,
  Employee,
  EmploymentType,
  Equipment,
  ITRequirements,
  NotificationCategory,
  RetentionClass,
  Role,
  Settings,
  TaskStatus,
} from './types'
import type { Database } from './data/database'

export interface NewEmployeeForm {
  firstName: string
  lastName: string
  email: string
  phone: string
  photo?: string
  title: string
  department: Department
  employmentType: EmploymentType
  startDate: string
  managerId: string
  location: string
  it: ITRequirements
}

export interface NewDepartureForm {
  employeeId: string
  departureDate: string
  reason: DepartureReason
  hrId: string
  itId: string
  managerId: string
  notes: string
  retentionClass: RetentionClass
  retentionReason: string
}

const DEVICE_KEY = 'fg-lifecycle-ui'
const LIVE_TABLES = ['onboardings', 'offboardings', 'tasks', 'account_requests', 'notifications']
type Device = Pick<Settings, 'theme' | 'sidebarCollapsed'>

function readDevice(): Device {
  const fallback: Device = { theme: 'system', sidebarCollapsed: false }
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(DEVICE_KEY) ?? '{}') }
  } catch {
    return fallback
  }
}

type Snapshot = { db: Database; userId: string; photos: Map<string, string> }
type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; snapshot: Snapshot }

export async function signOut() {
  await createClient().auth.signOut()
  window.location.assign('/signin')
}

function expire() {
  void createClient()
    .auth.signOut({ scope: 'local' })
    .finally(() => window.location.assign('/signin?expired=1'))
}

function useStoreValue() {
  const supabase = useMemo(() => createClient(), [])
  const toast = useToast()
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [device, setDevice] = useState<Device>({ theme: 'system', sidebarCollapsed: false })
  const sequence = useRef(0)
  const photoCache = useRef(new Map<string, string>())

  const reload = useCallback(async () => {
    const mine = ++sequence.current
    try {
      const { data: auth, error } = await supabase.auth.getUser()
      if (error || !auth.user) return expire()
      const db = await loadDatabase(supabase)
      const missing = db.employees.flatMap((e) => (e.photo_path && !photoCache.current.has(e.photo_path) ? [e.photo_path] : []))
      for (const [path, url] of await signPhotos(supabase, missing)) photoCache.current.set(path, url)
      // a slower, older request must not overwrite a newer one
      if (mine === sequence.current) setStatus({ kind: 'ready', snapshot: { db, userId: auth.user.id, photos: new Map(photoCache.current) } })
    } catch (e) {
      if (e instanceof DataError && e.sessionExpired) return expire()
      if (mine === sequence.current) setStatus((s) => (s.kind === 'ready' ? s : { kind: 'error', message: e instanceof Error ? e.message : String(e) }))
    }
  }, [supabase])

  useEffect(() => {
    setDevice(readDevice())
    void reload()
    const refresh = () => document.visibilityState === 'visible' && void reload()
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') window.location.assign('/signin')
    })
    // live updates (row-level security applies); the timer above remains the fallback
    let burst: number | undefined
    const live = supabase.channel('lifecycle')
    for (const table of LIVE_TABLES) {
      live.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        window.clearTimeout(burst)
        burst = window.setTimeout(() => void reload(), 400)
      })
    }
    live.subscribe()
    return () => {
      window.clearTimeout(burst)
      void supabase.removeChannel(live)
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      data.subscription.unsubscribe()
    }
  }, [reload, supabase])

  const pending = useRef(new Map<string, Promise<unknown>>())

  /** Runs one change, refreshes the data and reports failures. Identical calls in flight are merged. */
  const run = useCallback(
    <T,>(key: string, work: () => PromiseLike<{ data: T | null; error: { message: string; code?: string } | null; status?: number }>): Promise<{ data: T | null } | null> => {
      const running = pending.current.get(key)
      if (running) return running as Promise<{ data: T | null } | null>
      const task = (async () => {
        try {
          const { data, error, status: http } = await work()
          if (error) throw toDataError(error, http)
          await reload()
          return { data }
        } catch (e) {
          if (e instanceof DataError && e.sessionExpired) expire()
          else toast({ tone: 'danger', title: tr('The action could not be completed'), body: tr(e instanceof Error ? e.message : String(e)) })
          return null
        } finally {
          pending.current.delete(key)
        }
      })()
      pending.current.set(key, task)
      return task
    },
    [reload, toast],
  )

  const userId = status.kind === 'ready' ? status.snapshot.userId : ''

  const actions = useMemo(() => {
    const call = <T = null,>(name: string, args: Record<string, unknown>) => run<T>(name + JSON.stringify(args), () => supabase.rpc(name, args))
    const ok = async (p: Promise<unknown>) => (await p) !== null

    const uploadPhoto = async (dataUrl: string) => {
      const blob = await (await fetch(dataUrl)).blob()
      const path = `${crypto.randomUUID()}.jpg`
      const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw new Error('The photo could not be uploaded.')
      return path
    }

    return {
      refresh: reload,

      // ------------------------------------------------------------ settings & users
      updateSettings: async (patch: Partial<Settings>) => {
        const { theme, sidebarCollapsed, notificationPrefs, emailRetentionDays, reminderLeadDays, requireManagerApprovalForClosure } = patch
        if (theme !== undefined || sidebarCollapsed !== undefined) {
          setDevice((d) => {
            const next = { theme: theme ?? d.theme, sidebarCollapsed: sidebarCollapsed ?? d.sidebarCollapsed }
            try {
              localStorage.setItem(DEVICE_KEY, JSON.stringify(next))
            } catch {
              /* ignore */
            }
            return next
          })
        }
        if (notificationPrefs) {
          return ok(run('prefs' + JSON.stringify(notificationPrefs), () => supabase.from('profiles').update({ notification_prefs: notificationPrefs }).eq('id', userId)))
        }
        if (emailRetentionDays !== undefined || reminderLeadDays !== undefined || requireManagerApprovalForClosure !== undefined) {
          return ok(call('update_policy', { p_retention: emailRetentionDays ?? null, p_lead: reminderLeadDays ?? null, p_require_manager: requireManagerApprovalForClosure ?? null }))
        }
        return true
      },
      setUserRole: (id: string, role: Role | null) => ok(call('set_user_role', { p_user: id, p_role: fromRole(role) })),

      // ------------------------------------------------------------ notifications
      markRead: (id: string) => ok(run('read' + id, () => supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null))),
      markUnread: (id: string) => ok(run('unread' + id, () => supabase.from('notifications').update({ read_at: null }).eq('id', id))),
      markAllRead: (ids: string[]) =>
        ids.length ? ok(run('readall' + ids.join(), () => supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids).is('read_at', null))) : Promise.resolve(true),

      // ------------------------------------------------------------ employees & onboarding
      createOnboarding: async (f: NewEmployeeForm): Promise<string | null> => {
        const { photo, ...form } = f
        const r = await run<string>('create_onboarding' + f.email, async () => {
          try {
            const photoPath = photo ? await uploadPhoto(photo) : ''
            return await supabase.rpc('create_onboarding', { p: { ...form, photoPath } })
          } catch (e) {
            return { data: null, error: { message: (e as Error).message } }
          }
        })
        return r?.data ?? null
      },
      updateEmployee: (id: string, patch: Partial<Employee>) => ok(call('update_employee', { p_id: id, p: patch })),
      requestAccount: (caseId: string) => ok(call('request_account', { p_case: caseId })),
      decideAccountRequest: (requestId: string, approve: boolean, note: string) => ok(call('decide_account_request', { p_request: requestId, p_approve: approve, p_note: note })),
      sendAccess: async (employeeId: string) => {
        const r = await run<{ test: boolean }>('access' + employeeId, async () => {
          const res = await fetch('/api/employee-access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ employeeId }) })
          const json = await res.json().catch(() => ({}))
          return res.ok ? { data: json, error: null } : { data: null, error: { message: json.error ?? 'The access could not be created. Try again.' }, status: res.status }
        })
        return r?.data ?? null
      },
      pauseOnboarding: (caseId: string, reason: string) => ok(call('pause_onboarding', { p_case: caseId, p_reason: reason })),
      resumeOnboarding: (caseId: string) => ok(call('resume_onboarding', { p_case: caseId })),

      // ------------------------------------------------------------ tasks
      setTaskStatus: (id: string, s: TaskStatus) => ok(call('set_task_status', { p_id: id, p_status: s })),
      decideTask: (id: string, approve: boolean, note: string) => ok(call('decide_task', { p_id: id, p_approve: approve, p_note: note })),
      reassignTask: (id: string, assigneeId: string) => ok(call('reassign_task', { p_id: id, p_assignee: assigneeId })),
      addComment: (id: string, text: string) => ok(call('add_task_comment', { p_id: id, p_text: text })),

      // ------------------------------------------------------------ equipment
      reserveEquipment: (requestId: string, equipmentId: string) => ok(call('reserve_equipment', { p_request: requestId, p_equipment: equipmentId })),
      assignEquipment: (requestId: string) => ok(call('assign_equipment', { p_request: requestId })),
      markUnavailable: (requestId: string) => ok(call('mark_unavailable', { p_request: requestId })),
      createPurchaseRequest: (requestId: string, p: { estimatedCost: number; supplier: string; justification: string }) =>
        ok(call('create_purchase_request', { p_request: requestId, p_cost: p.estimatedCost, p_supplier: p.supplier, p_justification: p.justification })),
      decidePurchase: (requestId: string, approve: boolean, note: string, expectedDelivery?: string) =>
        ok(call('decide_purchase', { p_request: requestId, p_approve: approve, p_note: note, p_expected: approve ? (expectedDelivery ?? null) : null })),
      receivePurchase: (requestId: string, name: string, location: string) => ok(call('receive_purchase', { p_request: requestId, p_name: name, p_location: location })),
      retryRequest: (requestId: string) => ok(call('retry_request', { p_request: requestId })),
      addEquipment: (item: Omit<Equipment, 'id' | 'assetId' | 'status' | 'purchasedAt'>) => ok(call('add_equipment', { p: item })),
      setEquipmentStatus: (id: string, s: 'available' | 'maintenance' | 'unavailable') => ok(call('set_equipment_status', { p_id: id, p_status: s })),

      // ------------------------------------------------------------ offboarding
      createDeparture: async (f: NewDepartureForm): Promise<string | null> => (await call<string>('declare_departure', { p: f }))?.data ?? null,
      setAccessDecision: (caseId: string, itemId: string, decision: AccessItem['decision']) => ok(call('set_access_decision', { p_case: caseId, p_item: itemId, p_decision: decision })),
      completeAccessReview: (caseId: string) => ok(call('complete_access_review', { p_case: caseId })),
      saveEmailFollowup: (caseId: string, forwardingTo: string, autoReply: boolean) => ok(call('save_email_followup', { p_case: caseId, p_forwarding: forwardingTo, p_auto_reply: autoReply })),
      sendRemindersNow: (caseId: string) => ok(call('send_reminders_now', { p_case: caseId })),
      approveClosure: (caseId: string) => ok(call('approve_closure', { p_case: caseId })),
      confirmEquipmentReturned: (caseId: string) => ok(call('confirm_equipment_returned', { p_case: caseId })),
      closeAccount: (caseId: string) => ok(call('close_account', { p_case: caseId })),
      setRetention: (caseId: string, period: RetentionClass, reason: string) => ok(call('set_retention', { p_case: caseId, p_class: period, p_reason: reason })),
      anonymize: async (caseId: string, confirm: string) => {
        const r = await call<string | null>('anonymize_employee', { p_case: caseId, p_confirm: confirm })
        if (!r) return false
        if (r.data) {
          const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([r.data])
          if (error) toast({ tone: 'danger', title: tr('The photo could not be deleted'), body: tr('Delete it from the storage bucket: {item}', { item: r.data }) })
        }
        return true
      },
    }
  }, [reload, run, supabase, toast, userId])

  const ready = useMemo(() => {
    if (status.kind !== 'ready') return null
    const { db, userId: id, photos } = status.snapshot
    // decided before mapping: without a role the settings and files are not readable
    const role = toRole(db.profiles.find((p) => p.id === id)?.role)
    if (!role) return { state: null }
    const state: AppState = toState(db, { userId: id, role, device, photos })
    const user = state.users.find((u) => u.id === id)!
    const me = state.employees.find((e) => e.id === id)!
    return { state, user, me, role }
  }, [status, device])

  return { status, ready, actions, reload, device }
}

type Actions = ReturnType<typeof useStoreValue>['actions']
interface StoreValue {
  state: AppState
  actions: Actions
  me: Employee
  role: Role
  user: AppState['users'][number]
}
const StoreCtx = createContext<StoreValue | null>(null)

function LoadingScreen() {
  return (
    <div className="min-h-dvh bg-canvas lg:pl-[264px]" aria-busy="true" aria-label={tr('Loading')}>
      <aside className="fixed inset-y-0 left-0 hidden w-[264px] flex-col gap-3 border-r border-line bg-surface p-5 lg:flex">
        <Skeleton className="mb-6 h-8 w-40" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </aside>
      <div className="mx-auto max-w-[1440px] px-4 pt-24 sm:px-6 lg:px-10">
        <Skeleton className="mb-6 h-40 w-full" />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { status, ready, actions, reload, device } = useStoreValue()

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = device.theme === 'dark' || (device.theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1418' : '#1A2A33')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [device.theme])

  if (status.kind === 'error') {
    return (
      <main className="min-h-dvh bg-canvas px-4 pt-16">
        <Card className="mx-auto max-w-lg">
          <EmptyState
            icon={CloudOff}
            title={tr('The data could not be loaded')}
            body={status.message}
            action={
              <div className="flex gap-2">
                <Button onClick={() => void reload()}>{tr('Try again')}</Button>
                <Button variant="outline" onClick={() => void signOut()}>{tr('Sign out')}</Button>
              </div>
            }
          />
        </Card>
      </main>
    )
  }
  if (!ready) return <LoadingScreen />
  if (!ready.state) {
    return (
      <EmployeeSpace
        onSignOut={() => void signOut()}
        fallback={
          <main className="min-h-dvh bg-canvas px-4 pt-16">
            <Card className="mx-auto max-w-lg">
              <EmptyState
                icon={Lock}
                title={tr('No role assigned yet')}
                body={tr('Ask a System Administrator to give your account a role.')}
                action={<Button variant="outline" onClick={() => void signOut()}>{tr('Sign out')}</Button>}
              />
            </Card>
          </main>
        }
      />
    )
  }
  return <StoreCtx.Provider value={{ state: ready.state, user: ready.user, me: ready.me, role: ready.role, actions }}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const v = useContext(StoreCtx)
  if (!v) throw new Error('useStore must be used inside StoreProvider')
  return v
}

export type NotificationPrefs = Record<NotificationCategory, boolean>
