import { useId } from 'react'

// Shapes from Lordicon (wired-outline "approved mail": an envelope with a check badge), redrawn
// as plain SVG so they can be animated with CSS. Still at rest; plays once when the pointer
// enters (or the keyboard focuses) the closest `.group` parent: the envelope lifts, the badge
// pops and the check mark is drawn again. See .approve-* in index.css.
//
// Lordicon draws these at 3.7× inside a 430×430 frame; the paths below keep its local units.
const ENVELOPE = 'M-42.98,-19.56 V37.41 H43.05 V-19.56 Z'
const FLAP = 'M-42.37,-18.83 L-7.07,16.41 C-3.17,20.31 3.17,20.31 7.07,16.41 L42.37,-18.82'
const FOLDS = 'M0.6,4.75 C7.82,4.86 14.99,7.31 20.48,12.1 L41.75,30.6 M-41.25,30.25 L-20.27,12.06 C-14.52,7.07 -6.93,4.63 0.6,4.75'
// the closed flap, used to hide the folds behind it
const FLAP_FILL =
  'M-25.75,-24.83 C-32.37,-24.99 -33.96,-21.31 -29.29,-16.61 L-8.7,4.11 C-4.03,8.81 3.44,8.71 7.98,3.9 L25.51,-14.65 C30.05,-19.46 28.37,-23.5 21.75,-23.66 Z'
const BADGE = { cx: 32.87, cy: 33.54, r: 18.62 }

export function ApprovedMailIcon({ className, strokeWidth = 2, size = 36 }: { className?: string; strokeWidth?: number | string; size?: number; 'aria-hidden'?: boolean }) {
  const id = useId().replace(/:/g, '')
  // same weight as the other card icons once scaled up 3.7×
  const sw = (Number(strokeWidth) * 13.5) / 3.7
  return (
    <svg viewBox="0 0 430 430" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className={className} style={{ width: size, height: size }} aria-hidden>
      <defs>
        {/* cut the envelope where the badge sits */}
        <mask id={`approve-badge-${id}`} maskUnits="userSpaceOnUse" x="-120" y="-120" width="240" height="240">
          <rect x="-120" y="-120" width="240" height="240" fill="#fff" />
          <circle className="approve-badge" cx={BADGE.cx} cy={BADGE.cy} r={BADGE.r + sw} fill="#000" stroke="none" />
        </mask>
        {/* hide the folds behind the flap */}
        <mask id={`approve-flap-${id}`} maskUnits="userSpaceOnUse" x="-120" y="-120" width="240" height="240">
          <rect x="-120" y="-120" width="240" height="240" fill="#fff" />
          <path transform="translate(0.5 9.92)" d={FLAP_FILL} fill="#000" stroke="none" />
        </mask>
      </defs>
      <g transform="translate(216.84 178.31) scale(3.7)" strokeWidth={sw}>
        <g mask={`url(#approve-badge-${id})`}>
          <g className="approve-envelope">
            <path d={ENVELOPE} />
            <path d={FLAP} />
            <g mask={`url(#approve-flap-${id})`}>
              <path d={FOLDS} />
            </g>
          </g>
        </g>
        <g className="approve-badge">
          <circle cx={BADGE.cx} cy={BADGE.cy} r={BADGE.r} />
          <path className="approve-check" pathLength={1} d="M23.3,36.03 L29,41.72 L42.5,28.18" />
        </g>
      </g>
    </svg>
  )
}
