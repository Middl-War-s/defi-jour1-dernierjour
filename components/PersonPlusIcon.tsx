import { useId } from 'react'

// Shapes from Lordicon (wired-outline "person +"), redrawn as plain SVG so they can be animated
// with CSS. Still at rest; plays once when the pointer enters (or the keyboard focuses) the
// closest `.group` parent: the person bobs, the "+" badge pops and its cross turns.
// See .person-plus-* in index.css.
const BODY =
  'M-40.45,-67.5 C-98.19,-67.5 -145,-20.69 -145,37.05 L-145,67.5 L145,67.5 L145,37.05 C145,-20.69 98.19,-67.5 40.45,-67.5 Z'

export function PersonPlusIcon({ className, strokeWidth = 2, size = 36 }: { className?: string; strokeWidth?: number | string; size?: number; 'aria-hidden'?: boolean }) {
  const mask = `person-plus-mask-${useId().replace(/:/g, '')}`
  // Lordicon draws at 430×430; same stroke weight as the other card icons.
  const sw = Number(strokeWidth) * 13.5
  return (
    <svg viewBox="0 0 430 430" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} style={{ width: size, height: size }} aria-hidden>
      <defs>
        {/* cut the body where the badge sits */}
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="430" height="430">
          <rect width="430" height="430" fill="#fff" />
          <circle className="person-plus-badge" cx="320" cy="315" r={70 + sw} fill="#000" stroke="none" />
        </mask>
      </defs>
      <g className="person-plus-person">
        <circle cx="200.5" cy="112.5" r="67.5" />
        <g mask={`url(#${mask})`}>
          <path transform="translate(200 282.5)" d={BODY} />
        </g>
      </g>
      <g className="person-plus-badge">
        <circle cx="320" cy="315" r="70" />
        <path className="person-plus-cross" d="M320,285 V345 M290,315 H350" />
      </g>
    </svg>
  )
}
