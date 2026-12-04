import { FR_UI } from './fr-ui'
import { FR_PAGES } from './fr-pages'
import { FR_PAGES2 } from './fr-pages2'
import { FR_DATA } from './fr-data'
import { FR_KEYS } from './fr-keys'

/** Exact English → French strings. */
export const FR: Record<string, string> = { ...FR_UI, ...FR_PAGES, ...FR_PAGES2, ...FR_DATA, ...FR_KEYS, light: 'clair', dark: 'sombre', system: 'système', '· needed': '· requis' }
