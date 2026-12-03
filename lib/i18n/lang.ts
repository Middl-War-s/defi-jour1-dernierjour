// Current UI language. French is the default; dates and money read the locale from here.

export type Lang = 'en' | 'fr'

const KEY = 'fg-lang'

let current: Lang = 'fr'

export const getLang = () => current
export const intlLocale = () => (current === 'fr' ? 'fr-FR' : 'en-GB')

/** The preference saved on this device (browser only). */
export function storedLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

export function applyLang(l: Lang) {
  current = l
  document.documentElement.lang = l
}

export function storeLang(l: Lang) {
  applyLang(l)
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* ignore */
  }
}

const dtfCache = new Map<string, Intl.DateTimeFormat>()
/** Date formatter for the current language (memoised). */
export function dtf(opts: Intl.DateTimeFormatOptions) {
  const key = intlLocale() + JSON.stringify(opts)
  let f = dtfCache.get(key)
  if (!f) dtfCache.set(key, (f = new Intl.DateTimeFormat(intlLocale(), opts)))
  return f
}

const nfCache = new Map<string, Intl.NumberFormat>()
export function nf(opts: Intl.NumberFormatOptions = {}) {
  const key = intlLocale() + JSON.stringify(opts)
  let f = nfCache.get(key)
  if (!f) nfCache.set(key, (f = new Intl.NumberFormat(intlLocale(), opts)))
  return f
}
