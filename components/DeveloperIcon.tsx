import { useId } from 'react'

// Shapes from Lordicon (wired-outline "developer": glasses and </> on the shirt), redrawn as
// plain SVG so they can be animated with CSS. Still at rest; plays once when the pointer enters
// (or the keyboard focuses) the closest `.group` parent: the head nods, the glasses lift, and the
// </> brackets spread and snap back. See .dev-* in index.css.
const FACE_FILL =
  'M-1.94,-157 L1.94,-157 C35.67,-157 62.68,-129.03 61.51,-95.31 L59.57,-39.53 C58.45,-7.44 32.11,18 0,18 C-32.11,18 -58.45,-7.44 -59.57,-39.53 L-61.51,-95.31 C-62.68,-129.03 -35.67,-157 -1.94,-157 Z'
const NECK = 'M33.86,7.84 L33.86,26.78 C33.86,45.41 18.62,60.65 0,60.65 C-18.63,60.65 -33.88,45.41 -33.88,26.78 L-33.88,7.85'
const SHIRT =
  'M33.88,26.69 L41.5,26.69 C87.33,26.69 124.5,63.84 124.5,109.69 L124.5,137.44 C124.5,145.07 118.79,151.47 111.22,152.35 L82.18,155.71 C74.23,156.63 66.48,158.66 59.11,161.74 C40.2,169.64 20.11,173.61 0,173.66 C-20.39,173.66 -40.5,169.72 -59.41,161.86 L-59.61,161.77 C-67.3,158.58 -75.41,156.47 -83.69,155.52 L-111.22,152.35 C-118.79,151.47 -124.5,145.07 -124.5,137.44 L-124.5,109.69 C-124.5,63.84 -87.33,26.69 -41.5,26.69 L-33.86,26.69'
const FACE = 'M60.89,-76.63 L59.57,-39.53 C58.45,-7.44 32.11,18 0,18 C-32.11,18 -58.45,-7.44 -59.57,-39.53 L-60.64,-79.66'
const HAIR =
  'M-57.09,46.05 C-18.01,44.42 13.18,20.11 27.73,-14.04 C60.52,9.31 58.76,29.77 64.69,49.48 C79.07,29.83 76.25,-9.26 66.19,-24.68 C57.81,-37.52 42.52,-41.68 42.52,-41.68 C20.73,-46.97 -1.55,-39.14 -12.6,-34.18 C-17.2,-32.12 -22.53,-32.63 -26.62,-35.55 L-42.5,-46.88 C-48.44,-51.31 -56.85,-49.93 -61.07,-43.85 C-66.46,-36.06 -71.79,-24.4 -73.89,-10.43 C-78.82,22.43 -56.98,45.94 -56.98,45.94'
const LENS = 'M23.24,14.47 L-23.24,14.47 L-23.24,-14.47 L23.24,-14.47 Z'

export function DeveloperIcon({ className, strokeWidth = 2, size = 36 }: { className?: string; strokeWidth?: number | string; size?: number; 'aria-hidden'?: boolean }) {
  const mask = `dev-mask-${useId().replace(/:/g, '')}`
  // Lordicon draws at 430×430; a lighter stroke than the other card icons, as this one is detailed.
  const sw = Number(strokeWidth) * 8.5
  return (
    <svg viewBox="0 0 430 430" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} style={{ width: size, height: size }} aria-hidden>
      <defs>
        {/* the neck is hidden behind the chin */}
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="430" height="430">
          <rect width="430" height="430" fill="#fff" />
          <path transform="translate(215 215)" d={FACE_FILL} fill="#000" stroke="none" />
        </mask>
      </defs>
      <g mask={`url(#${mask})`}>
        <path transform="translate(215 215)" d={NECK} />
      </g>
      <path transform="translate(215 215)" d={SHIRT} />
      <g className="dev-head">
        <path transform="translate(215 215)" d={FACE} />
        <path transform="translate(211.14 89.68)" d={HAIR} />
        <g className="dev-glasses">
          <path transform="translate(177.8 149.52)" d={LENS} />
          <path transform="translate(252.23 149.52)" d={LENS} />
          <path d="M201.04,146.52 H228.98" />
        </g>
      </g>
      <g>
        <path className="dev-code-left" transform="translate(213.32 326.26)" d="M11,-16.21 L-11,0 L11,16.21" />
        <path className="dev-code-slash" transform="translate(255.2 326.26)" d="M5.25,-16.21 L-5.25,16.21" />
        <path className="dev-code-right" transform="translate(297.57 326.26)" d="M-11,-16.21 L11,0 L-11,16.21" />
      </g>
    </svg>
  )
}
