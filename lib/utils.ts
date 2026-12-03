import type { Employee } from './types'
import { dtf, nf } from './i18n/lang'
import { tr } from './i18n/t'

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

let counter = 0
export function uid(prefix = 'id') {
  counter = (counter + 1) % 1e6
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function isoDate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayISO() {
  return isoDate(new Date())
}

export function parseISO(iso: string) {
  // Date-only strings are interpreted as local dates.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(iso)
}

export function addDays(iso: string, n: number) {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}

export function daysFromToday(iso: string) {
  const a = parseISO(todayISO()).getTime()
  const b = parseISO(iso.slice(0, 10)).getTime()
  return Math.round((b - a) / 86400000)
}

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((parseISO(toIso.slice(0, 10)).getTime() - parseISO(fromIso.slice(0, 10)).getTime()) / 86400000)
}

// Formatters follow the current UI language (see ./i18n/lang).
const dateFmt = { format: (d: Date) => dtf({ day: 'numeric', month: 'short', year: 'numeric' }).format(d) }
const shortFmt = { format: (d: Date) => dtf({ day: 'numeric', month: 'short' }).format(d) }
const timeFmt = { format: (d: Date) => dtf({ hour: '2-digit', minute: '2-digit' }).format(d) }

export function fmtDate(iso?: string, short = false) {
  if (!iso) return '—'
  const d = parseISO(iso)
  return short ? shortFmt.format(d) : dateFmt.format(d)
}

export function fmtDateTime(iso: string) {
  const d = new Date(iso)
  return `${dateFmt.format(d)} · ${timeFmt.format(d)}`
}

export function relativeDay(iso: string) {
  const n = daysFromToday(iso)
  if (n === 0) return tr('Today')
  if (n === 1) return tr('Tomorrow')
  if (n === -1) return tr('Yesterday')
  if (n > 1 && n < 60) return tr('In {n} days', { n })
  if (n < -1 && n > -60) return tr('{n} days ago', { n: -n })
  return fmtDate(iso)
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return tr('Just now')
  if (diff < 3600) return tr('{n} min ago', { n: Math.floor(diff / 60) })
  if (diff < 86400) return tr('{n} h ago', { n: Math.floor(diff / 3600) })
  if (diff < 86400 * 7) return tr('{n} d ago', { n: Math.floor(diff / 86400) })
  return fmtDate(iso)
}

export function fullName(e?: Pick<Employee, 'firstName' | 'lastName'>) {
  return e ? `${e.firstName} ${e.lastName}`.trim() : '—'
}

export function initials(e?: Pick<Employee, 'firstName' | 'lastName'>) {
  if (!e) return '?'
  return `${e.firstName[0] ?? ''}${e.lastName[0] ?? ''}`.toUpperCase()
}

export function nowISO(offsetMinutes = 0) {
  return new Date(Date.now() + offsetMinutes * 60000).toISOString()
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

export function pct(done: number, total: number) {
  return total === 0 ? 0 : Math.round((done / total) * 100)
}

export const currency = { format: (n: number) => nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n) }
