import { tr } from '../lib/i18n/t'
import { motion } from 'framer-motion'
import { Check, ChevronRight } from 'lucide-react'
import { ONBOARDING_STAGES } from '../lib/workflow'
import { cn } from '../lib/utils'

export interface StageSummary {
  pct: number
  done: number
  total: number
  caption?: string
}

/** Horizontal six-stage onboarding journey. Each stage is a button opening its detail. */
export function JourneyTimeline({ stages, current, onSelect, compact }: { stages: StageSummary[]; current?: number; onSelect: (i: number) => void; compact?: boolean }) {
  return (
    <div className="scroll-thin -mx-1 overflow-x-auto px-1 pb-2">
      <ol className="relative grid min-w-[980px] grid-cols-6 gap-3">
        {/* connector */}
        <div aria-hidden className="absolute top-[22px] right-[8%] left-[8%] h-[2px] bg-line" />
        {ONBOARDING_STAGES.map((stage, i) => {
          const s = stages[i]
          const complete = s.total > 0 && s.pct === 100
          const isCurrent = current === i
          return (
            <li key={stage.number} className="relative">
              <motion.button
                type="button"
                onClick={() => onSelect(i)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                aria-label={tr(isCurrent ? 'Stage {n}, {stage}: {pct}% complete, current stage. Open details' : 'Stage {n}, {stage}: {pct}% complete. Open details', { n: stage.number, stage: stage.title, pct: s.pct })}
                className="group flex h-full w-full flex-col items-stretch text-left"
              >
                <span className="relative z-10 mb-3 flex justify-center">
                  <span
                    className={cn(
                      'flex size-11 items-center justify-center rounded-full border-2 text-[14px] font-bold tabular transition-colors',
                      complete ? 'border-success bg-success text-white dark:text-[#0e1418]' : isCurrent ? 'border-brand bg-surface text-brand shadow-[0_0_0_6px_var(--brand-soft)]' : 'border-line-strong bg-surface text-ink-3',
                    )}
                  >
                    {complete ? <Check className="size-5" strokeWidth={3} aria-hidden /> : stage.number}
                  </span>
                </span>
                <span
                  className={cn(
                    'flex flex-1 flex-col rounded-2xl border bg-surface p-4 transition-[transform,box-shadow,border-color] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-pop',
                    isCurrent ? 'border-brand/50 shadow-card' : 'border-line',
                  )}
                >
                  <span className="text-[11px] font-semibold tracking-[0.08em] text-accent uppercase">{tr(stage.window)}</span>
                  <span className="mt-1 text-[15px] leading-snug font-semibold text-ink">{tr(stage.title)}</span>
                  {!compact && (
                    <ul className="mt-3 flex flex-col gap-1.5">
                      {stage.tasks.slice(0, 4).map((t) => (
                        <li key={tr(t.title)} className="flex items-start gap-1.5 text-[12.5px] leading-snug text-ink-2">
                          <span aria-hidden className="mt-[7px] size-1 shrink-0 rounded-full bg-ink-3" />
                          <span className="line-clamp-2">{tr(t.title)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <span className="mt-auto pt-4">
                    <span className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-ink tabular">{s.pct}%</span>
                      <span className="text-ink-3">{s.caption ?? tr('{done}/{total} tasks', { done: s.done, total: s.total })}</span>
                    </span>
                    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                      <motion.span
                        className={cn('block h-full rounded-full', complete ? 'bg-success' : 'bg-brand')}
                        initial={{ width: 0 }}
                        animate={{ width: `${s.pct}%` }}
                        transition={{ duration: 0.9, delay: 0.15 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </span>
                    <span className="mt-3 flex items-center gap-1 text-[12px] font-semibold text-brand opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{tr('View details')}{' '}<ChevronRight className="size-3.5" aria-hidden />
                    </span>
                  </span>
                </span>
              </motion.button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
