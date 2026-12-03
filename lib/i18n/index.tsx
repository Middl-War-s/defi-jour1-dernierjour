'use client'

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react'
import { Languages } from 'lucide-react'
import { applyLang, storedLang, storeLang, type Lang } from './lang'
import { cn } from '../utils'

const LangCtx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'fr', setLang: () => {} })

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('fr')
  // The server renders French; the saved preference is applied after hydration.
  useEffect(() => {
    const saved = storedLang()
    applyLang(saved)
    setLangState(saved)
  }, [])
  const setLang = (l: Lang) => {
    storeLang(l)
    setLangState(l)
  }
  return <LangCtx.Provider value={{ lang, setLang }}>{children}</LangCtx.Provider>
}

export const useLang = () => useContext(LangCtx)

/** Re-mounts its content when the language changes, so every string re-renders. */
export function LangBoundary({ children }: { children: ReactNode }) {
  const { lang } = useLang()
  return <Fragment key={lang}>{children}</Fragment>
}

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang()
  const next: Lang = lang === 'fr' ? 'en' : 'fr'
  return (
    <button
      type="button"
      translate="no"
      onClick={() => setLang(next)}
      aria-label={lang === 'fr' ? 'Switch to English' : 'Passer en français'}
      title={lang === 'fr' ? 'Switch to English' : 'Passer en français'}
      className={cn(
        'flex h-10 items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-2.5 text-[13px] font-semibold text-ink-2 transition-colors hover:border-line-strong sm:px-3',
        className,
      )}
    >
      <Languages className="size-4 shrink-0" aria-hidden />
      <span className={cn('rounded-md px-1.5 py-0.5', lang === 'fr' ? 'bg-surface text-ink shadow-sm' : 'text-ink-3')}>FR</span>
      <span className={cn('rounded-md px-1.5 py-0.5', lang === 'en' ? 'bg-surface text-ink shadow-sm' : 'text-ink-3')}>EN</span>
    </button>
  )
}
