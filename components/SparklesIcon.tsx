/**
 * "Sparkles" icon (shape from Lordicon, wired-outline-2474-sparkles), redrawn as plain SVG so it
 * can be animated with CSS. It stays still and plays once each time the pointer enters (or the
 * keyboard focuses) the closest `.group` parent: the big star twinkles, the two small crosses pop.
 */
export function SparklesIcon({ className, strokeWidth = 2, size = 36 }: { className?: string; strokeWidth?: number | string; size?: number; 'aria-hidden'?: boolean }) {
  // Lordicon draws at 240×240 with a 15px stroke; scale the stroke like a 24px Lucide icon.
  const sw = Number(strokeWidth) * 7.5
  return (
    <svg viewBox="0 0 240 240" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} style={{ width: size, height: size }} aria-hidden>
      <g transform="translate(120 120)">
        <path className="sparkle-star" d=" M72.96,-9.07 C72.96,-9.07 29.33,-29.33 29.33,-29.33 C29.33,-29.33 9.07,-72.96 9.07,-72.96 C5.49,-80.68 -5.49,-80.68 -9.07,-72.96 C-9.07,-72.96 -29.33,-29.33 -29.33,-29.33 C-29.33,-29.33 -72.96,-9.07 -72.96,-9.07 C-80.68,-5.49 -80.68,5.49 -72.96,9.07 C-72.96,9.07 -29.33,29.33 -29.33,29.33 C-29.33,29.33 -9.07,72.96 -9.07,72.96 C-5.49,80.68 5.49,80.68 9.07,72.96 C9.07,72.96 29.33,29.33 29.33,29.33 C29.33,29.33 72.96,9.07 72.96,9.07 C80.68,5.49 80.68,-5.49 72.96,-9.07z" />
      </g>
      <g transform="translate(195 45)">
        <path className="sparkle-plus sparkle-plus-a" d="M0,-17.5 V17.5 M-17.5,0 H17.5" />
      </g>
      <g transform="translate(45 195)">
        <path className="sparkle-plus sparkle-plus-b" d="M0,-17.5 V17.5 M-17.5,0 H17.5" />
      </g>
    </svg>
  )
}
