import { tr } from '../lib/i18n/t'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

export type SortDir = 'asc' | 'desc'

export function SortTh<K extends string>({ k, label, sort, setSort, className }: { k: K; label: string; sort: { key: K; dir: SortDir }; setSort: (s: { key: K; dir: SortDir }) => void; className?: string }) {
  const active = sort.key === k
  const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-4 py-3 text-left first:pl-6 last:pr-6', className)}>
      <button
        type="button"
        onClick={() => setSort({ key: k, dir: active && sort.dir === 'asc' ? 'desc' : 'asc' })}
        className={cn('inline-flex items-center gap-1 text-[12px] font-semibold tracking-wide uppercase transition-colors', active ? 'text-ink' : 'text-ink-3 hover:text-ink')}
      >
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </th>
  )
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn('px-4 py-3 text-left text-[12px] font-semibold tracking-wide text-ink-3 uppercase first:pl-6 last:pr-6', className)}>
      {children}
    </th>
  )
}

export function Pagination({ page, pages, total, pageSize, onPage, noun = 'results' }: { page: number; pages: number; total: number; pageSize: number; onPage: (p: number) => void; noun?: string }) {
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <nav aria-label={tr('Pagination')} className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 sm:px-6">
      <p className="text-[13px] text-ink-3">{tr('Showing')}{' '}<span className="font-semibold text-ink tabular">{from}–{to}</span>{' '}{tr('of')}{' '}<span className="font-semibold text-ink tabular">{total}</span> {tr(noun)}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={tr('Previous page')} disabled={page <= 1} onClick={() => onPage(page - 1)} className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-3 disabled:opacity-35">
          <ChevronLeft className="size-4" />
        </button>
        {Array.from({ length: pages }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={tr('Page {n}', { n: i + 1 })}
            aria-current={page === i + 1 ? 'page' : undefined}
            onClick={() => onPage(i + 1)}
            className={cn('flex size-8 items-center justify-center rounded-lg text-[13px] font-semibold tabular', page === i + 1 ? 'bg-brand-soft text-brand-strong' : 'text-ink-2 hover:bg-surface-3')}
          >
            {i + 1}
          </button>
        ))}
        <button type="button" aria-label={tr('Next page')} disabled={page >= pages} onClick={() => onPage(page + 1)} className="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-3 disabled:opacity-35">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  )
}

export function usePaged<T>(rows: T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const p = Math.min(page, pages)
  return { rows: rows.slice((p - 1) * pageSize, p * pageSize), pages, page: p }
}
