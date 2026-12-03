import { useId } from 'react'

// Shapes from Lordicon (wired-outline "people" group), redrawn as plain SVG so they can be
// animated with CSS. Still at rest; plays once when the pointer enters (or the keyboard
// focuses) the closest `.group` parent: the two colleagues slide out from behind, the front
// person bobs. See .people-* in index.css.
const BODY =
  'M-41.32,25 C-94.44,25 -137.5,68.06 -137.5,121.18 L-137.5,150 L137.5,150 L137.5,121.18 C137.5,68.06 94.44,25 41.32,25 Z'
const HEAD = 'M72.5,-80 C72.5,-41.34 41.16,-10 2.5,-10 C-36.16,-10 -67.5,-41.34 -67.5,-80 C-67.5,-118.66 -36.16,-150 2.5,-150 C41.16,-150 72.5,-118.66 72.5,-80 Z'
const BACK_BODY =
  'M-33.9,20 C-82.83,20 -122.5,59.67 -122.5,108.6 L-122.5,125 L122.5,125 L122.5,108.6 C122.5,59.67 82.83,20 33.9,20 Z'
const BACK_HEAD = 'M62.5,-67.5 C62.5,-35.74 36.76,-10 5,-10 C-26.76,-10 -52.5,-35.74 -52.5,-67.5 C-52.5,-99.26 -26.76,-125 5,-125 C36.76,-125 62.5,-99.26 62.5,-67.5 Z'

export function PeopleIcon({ className, strokeWidth = 2, size = 36 }: { className?: string; strokeWidth?: number | string; size?: number; 'aria-hidden'?: boolean }) {
  const mask = `people-mask-${useId().replace(/:/g, '')}`
  // Lordicon draws at 430×430; scale the stroke so it matches the sparkles icon's weight.
  const sw = Number(strokeWidth) * 13.5
  return (
    <svg viewBox="0 0 430 430" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} style={{ width: size, height: size }} aria-hidden>
      <defs>
        {/* hide the colleagues where the front person stands */}
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="430" height="430">
          <rect width="430" height="430" fill="#fff" />
          <g transform="translate(212.5 200)" fill="#000" stroke="#000" strokeWidth={sw * 2.2}>
            <path className="people-front" d={BODY} />
            <path className="people-front" d={HEAD} />
          </g>
        </mask>
      </defs>
      <g mask={`url(#${mask})`} opacity={0.55}>
        <g transform="translate(136.5 206.25) scale(0.95)">
          <g className="people-back people-back-left">
            <path d={BACK_BODY} />
            <path d={BACK_HEAD} transform="translate(-7 -2)" />
          </g>
        </g>
        <g transform="translate(288.5 206.25) scale(0.95)">
          <g className="people-back people-back-right">
            <path d={BACK_BODY} />
            <path d={BACK_HEAD} transform="translate(-3 -2)" />
          </g>
        </g>
      </g>
      <g transform="translate(212.5 200)">
        <g className="people-front">
          <path d={BODY} />
          <path d={HEAD} />
        </g>
      </g>
    </svg>
  )
}
