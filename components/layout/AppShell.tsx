'use client'

import { tr } from '../../lib/i18n/t'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { LanguageToggle } from '../../lib/i18n'
import { NavLink, useLocation, useNavigate } from '../../lib/router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  CornerDownLeft,
  Laptop,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { signOut, useStore } from '../../lib/store'
import { approvalsFor, directory, openITRequests, unreadCount, visibleNotifications } from '../../lib/selectors'
import { cn, fullName, timeAgo } from '../../lib/utils'
import { ROLE_LABEL } from '../../lib/workflow'
import { FlaktLogo, FlaktMark } from '../Logo'
import { Avatar, IconButton, Popover } from '../ui'
import { NAV } from './nav'

function useTheme() {
  const { state, actions } = useStore()
  const pref = state.settings.theme
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1418' : '#1A2A33')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [pref])
  return { pref, set: (t: 'light' | 'dark' | 'system') => actions.updateSettings({ theme: t }) }
}

export function AppShell({ children }: { children: ReactNode }) {
  const onSignOut = () => void signOut()
  const { state, actions } = useStore()
  const collapsed = state.settings.sidebarCollapsed
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()
  useTheme()

  useEffect(() => setMobileOpen(false), [location.pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{tr('Skip to content')}</a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-surface transition-[width] duration-300 ease-[cubic-bezier(.22,1,.36,1)] lg:flex',
          collapsed ? 'w-[76px]' : 'w-[264px]',
        )}
        aria-label={tr('Primary')}
      >
        <SidebarContent collapsed={collapsed} onToggle={() => actions.updateSettings({ sidebarCollapsed: !collapsed })} onSignOut={onSignOut} />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[55] lg:hidden">
            <motion.div className="absolute inset-0 bg-[rgb(10_18_22/0.45)] backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside
              aria-label={tr('Primary')}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 40 }}
              className="absolute inset-y-0 left-0 flex w-[284px] max-w-[85vw] flex-col bg-surface shadow-pop"
            >
              <IconButton icon={X} label={tr('Close menu')} onClick={() => setMobileOpen(false)} className="absolute top-4 right-3" />
              <SidebarContent collapsed={false} onSignOut={onSignOut} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className={cn('flex min-h-dvh flex-col transition-[padding] duration-300 ease-[cubic-bezier(.22,1,.36,1)]', collapsed ? 'lg:pl-[76px]' : 'lg:pl-[264px]')}>
        <TopBar onMenu={() => setMobileOpen(true)} onSearch={() => setSearchOpen(true)} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-16 outline-none sm:px-6 lg:px-10 lg:pt-8">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            {children}
          </motion.div>
        </main>
        <footer className="border-t border-line px-6 py-5 text-center text-[12px] text-ink-3 lg:px-10">{tr('FläktGroup · De jour 1 à Dernier jour · Employee lifecycle management')}</footer>
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}

function SidebarContent({ collapsed, onToggle, onSignOut }: { collapsed: boolean; onToggle?: () => void; onSignOut: () => void }) {
  const { state, role, me, user } = useStore()
  const badges: Record<string, number> = {
    '/notifications': unreadCount(state, role, user.id),
    '/tasks': role === 'manager' || role === 'admin' ? approvalsFor(state, role, me.id).total : state.tasks.filter((t) => t.assigneeId === me.id && t.status !== 'done' && t.status !== 'pending_approval').length,
    '/equipment': role === 'it' || role === 'admin' ? openITRequests(state).length : 0,
  }
  const items = NAV.filter((n) => !n.roles || n.roles.includes(role))
  return (
    <>
      <div className={cn('flex h-[72px] shrink-0 items-center border-b border-line', collapsed ? 'justify-center px-2' : 'px-5')}>
        <NavLink to="/" className="flex items-center gap-3 rounded-lg" aria-label={tr('FläktGroup · De jour 1 à Dernier jour — Overview')}>
          {collapsed ? (
            <FlaktMark />
          ) : (
            <div className="flex flex-col">
              <FlaktLogo className="h-[26px] text-[#231f20] dark:text-white" />
              <span className="mt-1 text-[10.5px] font-semibold tracking-[0.16em] text-ink-3 uppercase">De jour 1 à Dernier jour</span>
            </div>
          )}
        </NavLink>
      </div>

      <nav className="scroll-thin flex-1 overflow-y-auto px-3 py-4" aria-label={tr('Main navigation')}>
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => {
            const Icon = item.icon
            const badge = badges[item.to] ?? 0
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  title={collapsed ? tr(item.label) : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex h-10 items-center gap-3 rounded-[10px] text-[14px] font-semibold transition-colors',
                      collapsed ? 'justify-center px-0' : 'px-3',
                      isActive ? 'text-brand-strong' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId={collapsed ? 'nav-active-c' : 'nav-active'} className="absolute inset-0 rounded-[10px] bg-brand-soft" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                      {isActive && !collapsed && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-accent-bright" aria-hidden />}
                      <Icon className="relative size-[18px] shrink-0" strokeWidth={isActive ? 2.3 : 2} aria-hidden />
                      {!collapsed && <span className="relative flex-1 truncate">{tr(item.label)}</span>}
                      {badge > 0 && (
                        <span
                          className={cn(
                            'relative flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular',
                            collapsed ? 'absolute top-0.5 right-2 h-4 min-w-4 bg-danger text-[10px] text-white dark:text-[#1b0d0b]' : isActive ? 'bg-surface text-brand-strong' : 'bg-surface-3 text-ink-2',
                          )}
                          aria-label={tr('{n} pending', { n: badge })}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-3">
        <div className={cn('flex items-center gap-3 rounded-xl p-2', collapsed && 'justify-center')}>
          <Avatar employee={me} size={36} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-ink">{fullName(me)}</p>
              <p className="truncate text-[12px] text-ink-3">{tr(ROLE_LABEL[role])}</p>
            </div>
          )}
          {!collapsed && <IconButton icon={LogOut} label={tr('Sign out')} onClick={onSignOut} className="size-9" />}
        </div>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            className={cn('mt-1 flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-[13px] font-semibold text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink', collapsed && 'justify-center px-0')}
            aria-label={collapsed ? tr('Expand sidebar') : tr('Collapse sidebar')}
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            {!collapsed && tr('Collapse')}
          </button>
        )}
      </div>
    </>
  )
}

function TopBar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { state, role, me, user, actions } = useStore()
  const navigate = useNavigate()
  const { pref, set } = useTheme()
  const notes = visibleNotifications(state, role).slice(0, 6)
  const unread = unreadCount(state, role, user.id)

  return (
    <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-4 backdrop-blur-xl backdrop-saturate-150 sm:gap-3 sm:px-6 lg:px-10">
      <IconButton icon={Menu} label={tr('Open menu')} onClick={onMenu} className="lg:hidden" />
      <div className="lg:hidden">
        <FlaktMark className="size-8" />
      </div>

      <button
        type="button"
        onClick={onSearch}
        className="group flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-line bg-surface-2 px-3 text-left text-[14px] text-ink-3 transition-colors hover:border-line-strong sm:max-w-md"
        aria-label={tr('Search employees, requests and equipment')}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">{tr('Search people, requests, assets…')}</span>
        <kbd className="hidden rounded-md border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink-3 sm:inline">Ctrl K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <LanguageToggle />

        <IconButton
          icon={pref === 'dark' ? Moon : pref === 'light' ? Sun : Monitor}
          label={tr('Theme: {theme}. Switch theme', { theme: pref })}
          onClick={() => set(pref === 'light' ? 'dark' : pref === 'dark' ? 'system' : 'light')}
          className="hidden sm:inline-flex"
        />

        <Popover
          label={tr('Notifications')}
          width={380}
          trigger={({ toggle, open, id }) => <IconButton icon={Bell} label={tr('Notifications, {n} unread', { n: unread })} badge={unread} onClick={toggle} aria-expanded={open} aria-controls={id} />}
        >
          {(close) => (
            <div>
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <p className="text-[14px] font-semibold text-ink">{tr('Notifications')}</p>
                <button type="button" className="text-[12.5px] font-semibold text-brand hover:underline" onClick={() => actions.markAllRead(notes.map((n) => n.id))}>{tr('Mark all as read')}</button>
              </div>
              <ul className="scroll-thin max-h-[380px] overflow-y-auto">
                {notes.map((n) => {
                  const isUnread = !n.readBy.includes(user.id)
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          actions.markRead(n.id)
                          close()
                          if (n.link) navigate(n.link)
                        }}
                        className="flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left transition-colors hover:bg-surface-2"
                      >
                        <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', isUnread ? 'bg-brand' : 'bg-transparent')} aria-hidden />
                        <span className="min-w-0">
                          <span className={cn('block text-[13.5px] text-ink', isUnread ? 'font-semibold' : 'font-medium')}>
                            {tr(n.title, n.vars)}
                            {isUnread && <span className="sr-only">{' '}{tr('(unread)')}</span>}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-2">{tr(n.body, n.vars)}</span>
                          <span className="mt-1 block text-[11.5px] text-ink-3">{timeAgo(n.at)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <button
                type="button"
                onClick={() => {
                  close()
                  navigate('/notifications')
                }}
                className="w-full px-4 py-3 text-center text-[13px] font-semibold text-brand hover:bg-surface-2"
              >{tr('View all notifications')}</button>
            </div>
          )}
        </Popover>

        <div className="hidden items-center gap-2.5 pl-1 md:flex">
          <Avatar employee={me} size={36} />
        </div>
      </div>
    </header>
  )
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, role } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (open) {
      setQ('')
      setActive(0)
    }
  }, [open])

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    type R = { id: string; label: string; sub: string; to: string; kind: string; icon: typeof Search }
    const out: R[] = []
    const match = (...xs: string[]) => !needle || xs.some((x) => x.toLowerCase().includes(needle))
    for (const n of NAV) if ((!n.roles || n.roles.includes(role)) && match(n.label, tr(n.label))) out.push({ id: n.to, label: tr(n.label), sub: tr('Page'), to: n.to, kind: tr('Pages'), icon: n.icon })
    for (const e of directory(state)) if (needle && match(fullName(e), e.title, e.department, e.email)) out.push({ id: e.id, label: fullName(e), sub: `${tr(e.title)} · ${tr(e.department)}`, to: `/employees/${e.id}`, kind: tr('Employees'), icon: Search })
    for (const c of state.onboarding) {
      const e = state.employees.find((x) => x.id === c.employeeId)
      if (needle && match(fullName(e), 'onboarding')) out.push({ id: c.id, label: `${tr('Onboarding')} · ${fullName(e)}`, sub: e ? tr(e.title) : '', to: `/onboarding/${c.id}`, kind: tr('Requests'), icon: UserPlus })
    }
    for (const c of state.offboarding) {
      const e = state.employees.find((x) => x.id === c.employeeId)
      if (needle && match(fullName(e), 'offboarding', 'departure')) out.push({ id: c.id, label: `${tr('Offboarding')} · ${fullName(e)}`, sub: tr(c.reason), to: `/offboarding/${c.id}`, kind: tr('Requests'), icon: UserMinus })
    }
    for (const it of state.equipment) if (needle && match(it.assetId, it.name, it.category)) out.push({ id: it.id, label: `${it.assetId} · ${it.name}`, sub: tr(it.category), to: `/equipment?q=${encodeURIComponent(it.assetId)}`, kind: tr('Equipment'), icon: Laptop })
    return out.slice(0, 12)
  }, [q, state, role])

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  // give the focus back to whatever opened the search
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    return () => opener?.focus?.()
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(`cmd-option-${active}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab') e.preventDefault() // results are chosen with the arrow keys
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((a) => Math.min(a + 1, results.length - 1))
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((a) => Math.max(a - 1, 0))
      }
      if (e.key === 'Enter' && results[active]) go(results[active].to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  let lastKind = ''
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-[rgb(10_18_22/0.45)] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={tr('Search')}
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 480, damping: 36 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-pop"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 text-ink-3" aria-hidden />
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setActive(0)
                }}
                placeholder={tr('Search people, requests, assets or pages')}
                aria-label={tr('Search')}
                role="combobox"
                aria-expanded="true"
                aria-controls="cmd-results"
                aria-activedescendant={results[active] ? `cmd-option-${active}` : undefined}
                className="h-14 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-3"
              />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] font-semibold text-ink-3">Esc</kbd>
            </div>
            <ul id="cmd-results" role="listbox" className="scroll-thin max-h-[56vh] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-10 text-center text-[14px] text-ink-3">{tr('No results for “{from}”', { from: q })}</li>}
              {results.map((r, i) => {
                const header = r.kind !== lastKind
                lastKind = r.kind
                const Icon = r.icon
                return (
                  <li key={r.kind + r.id} id={`cmd-option-${i}`} role="option" aria-selected={i === active}>
                    {header && <p aria-hidden className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{r.kind}</p>}
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(r.to)}
                      className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === active ? 'bg-brand-soft' : '')}
                    >
                      <Icon className="size-4 shrink-0 text-ink-3" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-ink">{r.label}</span>
                        <span className="block truncate text-[12px] text-ink-3">{r.sub}</span>
                      </span>
                      {i === active && <CornerDownLeft className="size-4 text-ink-3" aria-hidden />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
