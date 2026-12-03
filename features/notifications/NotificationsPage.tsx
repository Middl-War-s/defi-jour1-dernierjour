import { tr } from '../../lib/i18n/t'
import { useState } from 'react'
import { useNavigate } from '../../lib/router'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, BellOff, CheckCheck, ClipboardCheck, KeyRound, Laptop, ListChecks, Mail, MailOpen, UserMinus, UserPlus, type LucideIcon } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { NotificationCategory } from '../../lib/types'
import { visibleNotifications } from '../../lib/selectors'
import { cn, fmtDateTime, timeAgo } from '../../lib/utils'
import { Button, Card, CardHeader, EmptyState, PageHeader, Segmented, Switch, useToast } from '../../components/ui'

export const CATEGORY_META: Record<NotificationCategory, { label: string; icon: LucideIcon; tone: string }> = {
  onboarding: { label: 'Onboarding', icon: UserPlus, tone: 'bg-info-soft text-info' },
  equipment: { label: 'Equipment', icon: Laptop, tone: 'bg-accent-soft text-accent' },
  approval: { label: 'Approvals', icon: ClipboardCheck, tone: 'bg-warning-soft text-warning' },
  account: { label: 'Accounts', icon: KeyRound, tone: 'bg-brand-soft text-brand' },
  offboarding: { label: 'Offboarding', icon: UserMinus, tone: 'bg-danger-soft text-danger' },
  task: { label: 'Tasks', icon: ListChecks, tone: 'bg-surface-3 text-ink-2' },
}

export function NotificationsPage() {
  const { state, role, user, actions } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState<'all' | 'unread' | NotificationCategory>('all')
  const all = visibleNotifications(state, role)
  const unread = all.filter((n) => !n.readBy.includes(user.id))
  const shown = all.filter((n) => (tab === 'all' ? true : tab === 'unread' ? !n.readBy.includes(user.id) : n.category === tab))

  return (
    <>
      <PageHeader
        eyebrow={tr('Inbox')}
        title={tr('Notifications')}
        subtitle={tr('In-app alerts for your role.')}
        actions={
          <Button
            variant="outline"
            icon={CheckCheck}
            disabled={unread.length === 0}
            onClick={async () => {
              if (await actions.markAllRead(unread.map((n) => n.id))) toast({ tone: 'success', title: tr('All notifications marked as read') })
            }}
          >{tr('Mark all as read')}</Button>
        }
      />
      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1fr_340px]">
        <Card>
          <div className="border-b border-line p-4 sm:p-5">
            <Segmented
              label={tr('Notification categories')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'all', label: tr('All'), count: all.length },
                { value: 'unread', label: tr('Unread'), count: unread.length },
                ...(Object.keys(CATEGORY_META) as NotificationCategory[]).map((c) => ({ value: c, label: tr(CATEGORY_META[c].label), count: all.filter((n) => n.category === c).length })),
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon={Bell} title={tr('You’re all caught up')} body={tr('No notifications in this category.')} />
          ) : (
            <ul>
              <AnimatePresence initial={false}>
                {shown.map((n) => {
                  const meta = CATEGORY_META[n.category]
                  const Icon = meta.icon
                  const isUnread = !n.readBy.includes(user.id)
                  return (
                    <motion.li key={n.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('group flex gap-4 border-b border-line/70 px-5 py-4 last:border-0 sm:px-6', isUnread && 'bg-brand-softer')}>
                      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', meta.tone)}>
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          actions.markRead(n.id)
                          if (n.link) navigate(n.link)
                        }}
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <span className={cn('text-[14.5px] text-ink', isUnread ? 'font-semibold' : 'font-medium')}>{tr(n.title, n.vars)}</span>
                          {isUnread && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand px-1.5 py-px text-[10.5px] font-bold text-white dark:text-[#0e1418]">{tr('New')}</span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[13.5px] text-ink-2">{tr(n.body, n.vars)}</span>
                        <span className="mt-1 block text-[12px] text-ink-3" title={fmtDateTime(n.at)}>
                          {tr(meta.label)} · {timeAgo(n.at)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => (isUnread ? actions.markRead(n.id) : actions.markUnread(n.id))}
                        aria-label={isUnread ? tr('Mark as read') : tr('Mark as unread')}
                        title={isUnread ? tr('Mark as read') : tr('Mark as unread')}
                        className="flex size-9 shrink-0 items-center justify-center self-start rounded-lg text-ink-3 opacity-100 transition hover:bg-surface-3 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                      >
                        {isUnread ? <MailOpen className="size-4" /> : <Mail className="size-4" />}
                      </button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader title={tr('Notification preferences')} subtitle={tr('Choose which categories appear in your inbox')} />
          <ul className="flex flex-col gap-1 px-3 pb-4">
            {(Object.keys(CATEGORY_META) as NotificationCategory[]).map((c) => {
              const meta = CATEGORY_META[c]
              const Icon = meta.icon
              const on = state.settings.notificationPrefs[c]
              return (
                <li key={c} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                  <span className={cn('flex size-8 items-center justify-center rounded-lg', meta.tone)}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="flex-1 text-[14px] font-semibold text-ink">{tr(meta.label)}</span>
                  <Switch
                    checked={on}
                    label={tr('{category} notifications', { category: meta.label })}
                    onChange={(v) => {
                      void actions.updateSettings({ notificationPrefs: { ...state.settings.notificationPrefs, [c]: v } }).then((saved) => saved && toast({ tone: 'info', title: tr(v ? '{category} notifications on' : '{category} notifications muted', { category: meta.label }) }))
                    }}
                  />
                </li>
              )
            })}
          </ul>
          <p className="flex items-center gap-2 border-t border-line px-6 py-4 text-[12.5px] text-ink-3">
            <BellOff className="size-4" aria-hidden />{' '}{tr('Muted categories are hidden, not deleted.')}</p>
        </Card>
      </div>
    </>
  )
}
