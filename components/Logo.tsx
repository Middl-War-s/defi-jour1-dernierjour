import { LOGO_MARKUP, LOGO_VIEWBOX } from './logoMarkup'
import { cn } from '../lib/utils'

/** Official FläktGroup wordmark (vector from flaktgroup.com). Letterforms follow currentColor. */
export function FlaktLogo({ className, title = 'FläktGroup' }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label={title}
      className={cn('h-7 w-auto', className)}
      fillRule="evenodd"
      clipRule="evenodd"
      dangerouslySetInnerHTML={{ __html: LOGO_MARKUP }}
    />
  )
}

/** Compact mark used when the sidebar is collapsed. */
export function FlaktMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} role="img" aria-label="FläktGroup">
      <defs>
        <linearGradient id="fg-mark" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#c2b59b" />
          <stop offset="1" stopColor="#7b6e5e" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#1A2A33" />
      <path d="M20 16h26v7H28v7h15v7H28v11h-8z" fill="url(#fg-mark)" />
    </svg>
  )
}
