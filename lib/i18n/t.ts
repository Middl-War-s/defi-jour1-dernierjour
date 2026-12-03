// Keyed translation: the English string (with {placeholders}) is the key.
import { FR } from './fr'
import { dtf, getLang, nf } from './lang'

export type Vars = Record<string, string | number | boolean | null | undefined>

const LOWER = new Map(Object.entries(FR).map(([k, v]) => [k.toLowerCase(), v]))

function lookup(s: string): string {
  if (getLang() !== 'fr') return s
  const exact = FR[s]
  if (exact !== undefined) return exact
  const v = LOWER.get(s.toLowerCase())
  if (v === undefined) return s
  // keep the case of the first letter ("in progress" vs "In progress")
  return s[0] !== s[0].toUpperCase() ? v.charAt(0).toLowerCase() + v.slice(1) : v
}

/** Variables are translated too when they are known terms; dates and costs follow the locale. */
function formatVar(name: string, value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return dtf({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d))
  }
  if (name === 'cost') return nf({ maximumFractionDigits: 0 }).format(Number(value))
  if (name.endsWith('_lc')) return value.split(', ').map((x) => lookup(x).toLowerCase()).join(', ')
  // names and free text are never dictionary keys
  if (['name', 'note', 'to', 'from', 'item', 'asset', 'reference'].includes(name)) return value
  return lookup(value)
}

export function tr(key: string, vars?: Vars): string {
  const text = lookup(key)
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? formatVar(name, String(vars[name] ?? '')) : m))
}

/** Picks the singular or plural key; {n} is replaced by the count. */
export function plural(n: number, one: string, many: string, vars?: Vars) {
  return tr(n === 1 ? one : many, { n, ...vars })
}
