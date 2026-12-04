import { tr } from '../lib/i18n/t'
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react'
import type { Employee } from '../lib/types'
import { cn, fullName, initials } from '../lib/utils'

// ---------------------------------------------------------------- Button

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'accent' | 'inverse'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-soft',
  secondary: 'bg-brand-soft text-brand-strong hover:bg-brand-soft/70 dark:text-brand-strong',
  outline: 'border border-line-strong bg-surface text-ink hover:bg-surface-2 hover:border-ink-3',
  ghost: 'text-ink-2 hover:bg-surface-3 hover:text-ink',
  destructive: 'bg-danger text-white hover:brightness-95 dark:text-[#1b0d0b]',
  accent: 'bg-accent-soft text-accent hover:brightness-[0.97]',
  inverse: 'bg-white text-[#1a2a33] hover:bg-white/90 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)]',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-[10px]',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: LucideIcon
  iconRight?: LucideIcon
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, className, children, type = 'button', onClick, disabled, ...rest },
  ref,
) {
  // A handler that returns a promise keeps the button disabled until it settles.
  const [busy, setBusy] = useState(false)
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform,filter] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={
        onClick &&
        ((e) => {
          const result: unknown = onClick(e)
          if (result instanceof Promise) {
            setBusy(true)
            void result.finally(() => setBusy(false))
          }
        })
      }
      {...rest}
    >
      {Icon && <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} strokeWidth={2.2} aria-hidden />}
      {children}
      {IconRight && <IconRight className={size === 'sm' ? 'size-3.5' : 'size-4'} strokeWidth={2.2} aria-hidden />}
    </button>
  )
})

export function IconButton({ icon: Icon, label, className, badge, ...rest }: { icon: LucideIcon; label: string; badge?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('relative inline-flex size-10 items-center justify-center rounded-[10px] text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink', className)}
      {...rest}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      {badge ? (
        <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-white ring-2 ring-surface dark:text-[#1b0d0b]">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
    </button>
  )
}

// ---------------------------------------------------------------- Card

export function Card({ className, children, hover, as: As = 'section', ...rest }: { className?: string; children: ReactNode; hover?: boolean; as?: 'section' | 'div' | 'article' } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As
      className={cn(
        'min-w-0 rounded-card border border-line bg-surface shadow-card',
        hover && 'transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop',
        className,
      )}
      {...rest}
    >
      {children}
    </As>
  )
}

export function CardHeader({ title, subtitle, action, className, id }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-6', className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-[17px] leading-tight font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- Badge

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'accent'
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-ink-2',
  brand: 'bg-brand-soft text-brand-strong',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  accent: 'bg-accent-soft text-accent',
}

export function Badge({ tone = 'neutral', icon: Icon, children, className, dot }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] leading-none font-semibold whitespace-nowrap', tones[tone], className)}>
      {Icon ? <Icon className="size-3.5" strokeWidth={2.4} aria-hidden /> : dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  )
}

// ---------------------------------------------------------------- Avatar

export function Avatar({ employee, size = 40, className, ring }: { employee?: Employee; size?: number; className?: string; ring?: boolean }) {
  const hue = employee?.hue ?? 200
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.36) }
  if (employee?.photo) {
    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from storage
    return <img src={employee.photo} alt={fullName(employee)} style={style} className={cn('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-surface', className)} />
  }
  return (
    <span
      role="img"
      aria-label={fullName(employee)}
      style={{
        ...style,
        background: `linear-gradient(145deg, hsl(${hue} 32% 88%), hsl(${(hue + 25) % 360} 28% 78%))`,
        color: `hsl(${hue} 35% 28%)`,
      }}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide select-none', ring && 'ring-2 ring-surface', className)}
    >
      {initials(employee)}
    </span>
  )
}

export function AvatarStack({ employees, size = 28, max = 4 }: { employees: (Employee | undefined)[]; size?: number; max?: number }) {
  const list = employees.filter(Boolean) as Employee[]
  return (
    <div className="flex -space-x-2">
      {list.slice(0, max).map((e) => (
        <Avatar key={e.id} employee={e} size={size} ring />
      ))}
      {list.length > max && (
        <span style={{ width: size, height: size }} className="inline-flex items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold text-ink-2 ring-2 ring-surface">
          +{list.length - max}
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Progress

export function Progress({ value, tone = 'brand', className, label, size = 'md' }: { value: number; tone?: 'brand' | 'success' | 'warning' | 'danger' | 'accent'; className?: string; label?: string; size?: 'sm' | 'md' }) {
  const reduce = useReducedMotion()
  const color = { brand: 'bg-brand', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', accent: 'bg-accent-bright' }[tone]
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? tr('Progress')}
      className={cn('w-full overflow-hidden rounded-full bg-surface-3', size === 'sm' ? 'h-1.5' : 'h-2', className)}
    >
      <motion.div
        className={cn('h-full rounded-full', color)}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  )
}

export function ProgressRing({ value, size = 44, stroke = 4, tone = 'var(--brand)', children }: { value: number; size?: number; stroke?: number; tone?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const reduce = useReducedMotion()
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={tr('{pct}% complete', { pct: value })}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (value / 100) * c }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold text-ink tabular">{children ?? `${value}%`}</span>
    </div>
  )
}

// ---------------------------------------------------------------- Form fields

interface FieldInfo {
  id: string
  describedBy?: string
  required?: boolean
  invalid: boolean
}
const FieldCtx = createContext<FieldInfo | null>(null)

/** What the surrounding Field tells screen readers about its control. */
function useFieldProps(own: { id?: string; 'aria-describedby'?: string; 'aria-required'?: boolean | 'true' | 'false' }, invalid?: boolean) {
  const field = useContext(FieldCtx)
  if (!field || (own.id ?? field.id) !== field.id) return { 'aria-invalid': invalid || undefined }
  return {
    id: field.id,
    'aria-describedby': own['aria-describedby'] ?? field.describedBy,
    'aria-required': own['aria-required'] ?? (field.required || undefined),
    'aria-invalid': invalid || field.invalid || undefined,
  }
}

export function Field({ label, hint, error, children, required, className, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; required?: boolean; className?: string; htmlFor?: string }) {
  const generated = useId()
  const id = htmlFor ?? generated
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">
        {label}
        {required && (
          <span className="text-danger" aria-hidden>
            {' '}*
          </span>
        )}
      </label>
      <FieldCtx.Provider value={{ id, describedBy, required, invalid: !!error }}>{children}</FieldCtx.Provider>
      {error ? (
        <p id={describedBy} role="alert" className="flex items-center gap-1 text-[12.5px] font-medium text-danger">
          <XCircle className="size-3.5" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p id={describedBy} className="text-[12.5px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  )
}

const inputBase =
  'h-10 w-full rounded-[10px] border bg-surface px-3 text-[14px] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] outline-none focus:border-brand focus:ring-4 focus:ring-[var(--ring)]/25 disabled:opacity-60'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  const field = useFieldProps(rest, invalid)
  return <input ref={ref} className={cn(inputBase, invalid ? 'border-danger' : 'border-input', className)} {...rest} {...field} />
})

export function Select({ className, invalid, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  const field = useFieldProps(rest, invalid)
  return (
    <select className={cn(inputBase, 'appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9', invalid ? 'border-danger' : 'border-input', className)} style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a8f99' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")` }} {...rest} {...field}>
      {children}
    </select>
  )
}

export function Textarea({ className, invalid, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  const field = useFieldProps(rest, invalid)
  return <textarea className={cn(inputBase, 'h-auto min-h-[88px] py-2.5 leading-relaxed', invalid ? 'border-danger' : 'border-input', className)} {...rest} {...field} />
}

export function Checkbox({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: string; disabled?: boolean }) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn('group flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors', checked ? 'border-brand/50 bg-brand-softer' : 'border-line hover:border-line-strong', disabled && 'cursor-not-allowed opacity-60')}>
      <input id={id} type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className={cn('mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand', checked ? 'border-primary bg-primary' : 'border-input bg-surface')}>
        {checked && (
          <svg viewBox="0 0 16 16" className="size-3 text-white" fill="none" stroke="currentColor" strokeWidth={2.6}>
            <path d="m3.5 8.5 3 3 6-7" />
          </svg>
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[12.5px] text-ink-2">{description}</span>}
      </span>
    </label>
  )
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50', checked ? 'bg-success' : 'bg-input')}
    >
      <span className={cn('inline-block size-[22px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.2)] transition-transform duration-200', checked ? 'translate-x-[20px]' : 'translate-x-[2px]')} />
    </button>
  )
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label: string; className?: string }) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className={cn('scroll-thin inline-flex max-w-full overflow-x-auto rounded-xl bg-surface-3 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn('relative flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] px-3 text-[13px] font-semibold whitespace-nowrap transition-colors', active ? 'text-ink' : 'text-ink-2 hover:text-ink')}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-[9px] bg-surface shadow-soft" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && <span className={cn('relative rounded-full px-1.5 text-[11px] tabular', active ? 'bg-brand-soft text-brand-strong' : 'bg-surface/70 text-ink-3')}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Page header / empty

let wantedTitle = ''

/** Names the browser tab after the current page. Renders nothing; use once per page. */
export function PageTitle({ title }: { title: string }) {
  useEffect(() => {
    wantedTitle = `${title} · FläktGroup`
    const apply = () => {
      if (document.title !== wantedTitle) document.title = wantedTitle
    }
    apply()
    // the framework writes its default title again after some navigations
    const observer = new MutationObserver(apply)
    observer.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => observer.disconnect()
  }, [title])
  return null
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-end md:justify-between">
      <PageTitle title={title} />
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-[12px] font-semibold tracking-[0.08em] text-accent uppercase">{eyebrow}</p>}
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, body, action, compact }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-6 py-8' : 'px-6 py-14')}>
      <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Icon className="size-6" strokeWidth={1.8} aria-hidden />
      </span>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-sm text-[13.5px] text-ink-2">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- Modal & Drawer

function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const node = ref.current
    const t = window.setTimeout(() => {
      const first = node?.querySelector<HTMLElement>('[data-autofocus], input, select, textarea, button:not([data-close])')
      ;(first ?? node)?.focus()
    }, 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      }
      if (e.key === 'Tab' && node) {
        const f = [...node.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null)
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open])
  return ref
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const ref = useFocusTrap(open, onClose)
  const titleId = useId()
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-[rgb(10_18_22/0.45)] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={cn('relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[22px] border border-line bg-surface shadow-pop outline-none sm:rounded-[20px]', widths[size])}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 pt-5 pb-4">
              <div>
                <h2 id={titleId} className="text-[18px] font-semibold tracking-[-0.01em] text-ink">
                  {title}
                </h2>
                {description && <div className="mt-1 text-[13.5px] text-ink-2">{description}</div>}
              </div>
              <IconButton icon={X} label={tr('Close dialog')} onClick={onClose} data-close className="-mt-1 -mr-2 size-9" />
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-2 px-6 py-4 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = tr('Confirm'), tone = 'primary', children }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string; tone?: 'primary' | 'destructive'; children?: ReactNode }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button
            variant={tone}
            data-autofocus
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[14px] leading-relaxed text-ink-2">{body}</div>
      {children}
    </Modal>
  )
}

export function Drawer({ open, onClose, title, children, footer, subtitle }: { open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useFocusTrap(open, onClose)
  const titleId = useId()
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]">
          <motion.div className="absolute inset-0 bg-[rgb(10_18_22/0.4)] backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 40 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col border-l border-line bg-surface shadow-pop outline-none"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 pt-5 pb-4">
              <div className="min-w-0">
                <h2 id={titleId} className="text-[18px] font-semibold text-ink">
                  {title}
                </h2>
                {subtitle && <div className="mt-1 text-[13px] text-ink-2">{subtitle}</div>}
              </div>
              <IconButton icon={X} label={tr('Close panel')} onClick={onClose} data-close className="-mt-1 -mr-2 size-9" />
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-6 py-4">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}

// ---------------------------------------------------------------- Toasts

interface ToastItem {
  id: number
  title: string
  body?: string
  tone: 'success' | 'info' | 'warning' | 'danger'
}
const ToastCtx = createContext<(t: Omit<ToastItem, 'id'>) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((p) => [...p.slice(-3), { ...t, id }])
    // errors and warnings stay until dismissed, so they can be read at any pace
    if (t.tone === 'success' || t.tone === 'info') window.setTimeout(() => setItems((p) => p.filter((x) => x.id !== id)), 6000)
  }, [])
  const icons = { success: CheckCircle2, info: Info, warning: AlertTriangle, danger: XCircle }
  const colors = { success: 'text-success', info: 'text-info', warning: 'text-warning', danger: 'text-danger' }
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed right-4 bottom-4 left-4 z-[80] flex flex-col items-end gap-2 sm:left-auto">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = icons[t.tone]
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                role={t.tone === 'danger' ? 'alert' : 'status'}
                className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-pop backdrop-blur-md"
              >
                <Icon className={cn('mt-0.5 size-5 shrink-0', colors[t.tone])} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-ink">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-[13px] text-ink-2">{t.body}</p>}
                </div>
                <button type="button" aria-label={tr('Dismiss notification')} onClick={() => setItems((p) => p.filter((x) => x.id !== t.id))} className="rounded-md p-0.5 text-ink-3 hover:text-ink">
                  <X className="size-4" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

export function useToast() {
  return useContext(ToastCtx)
}

// ---------------------------------------------------------------- Popover menu

export function Popover({ trigger, children, align = 'right', width = 280, label }: { trigger: (p: { open: boolean; toggle: () => void; id: string }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number; label: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o), id })}
      <AnimatePresence>
        {open && (
          <motion.div
            id={id}
            role="dialog"
            aria-label={label}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
            style={{ width: `min(${width}px, calc(100vw - 24px))`, transformOrigin: align === 'right' ? 'top right' : 'top left' }}
            className={cn('absolute top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-line bg-surface shadow-pop', align === 'right' ? 'right-0' : 'left-0')}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------- Misc

export function StatCard({ icon: Icon, label, value, hint, trend, tone = 'brand', onClick }: { icon: LucideIcon | ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>; label: string; value: ReactNode; hint?: string; trend?: { value: string; up: boolean; good: boolean }; tone?: 'brand' | 'accent' | 'warning' | 'danger' | 'success' | 'info'; onClick?: () => void }) {
  const toneCls = { brand: 'bg-brand-soft text-brand', accent: 'bg-accent-soft text-accent', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', success: 'bg-success-soft text-success', info: 'bg-info-soft text-info' }[tone]
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp
      onClick={onClick}
      className={cn('group flex w-full flex-col rounded-card border border-line bg-surface p-5 text-left shadow-card transition-[transform,box-shadow,border-color] duration-200', onClick && 'cursor-pointer hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop')}
    >
      <div className="flex items-center justify-between">
        <span className={cn('flex size-10 items-center justify-center rounded-xl', toneCls)}>
          <Icon className="size-[19px]" strokeWidth={2} aria-hidden />
        </span>
        {trend && (
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold tabular', trend.good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
            <span aria-hidden>{trend.up ? '↑' : '↓'}</span> {trend.value}
            <span className="sr-only">{trend.up ? tr('increase') : tr('decrease')}</span>
          </span>
        )}
      </div>
      <p className="mt-4 text-[30px] leading-none font-bold tracking-[-0.02em] text-ink tabular">{value}</p>
      <p className="mt-2 text-[13.5px] font-semibold text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-ink-3">{hint}</p>}
    </Comp>
  )
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">{label}</dt>
      <dd className="mt-1 truncate text-[14px] font-medium text-ink">{children}</dd>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-surface-3', className)} />
}

export function SearchInput({ value, onChange, placeholder, className, label }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string; label: string }) {
  return (
    <div className={cn('relative', className)}>
      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth={2}>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input type="search" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(inputBase, 'border-input pl-9')} />
    </div>
  )
}
