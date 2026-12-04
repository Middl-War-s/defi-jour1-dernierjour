// Reads everything the signed-in user is allowed to see (row-level security decides).

import type { SupabaseClient } from '@supabase/supabase-js'
import { COLUMNS, type Database, type Table } from './database'

const PAGE = 1000

export class DataError extends Error {
  constructor(
    message: string,
    readonly sessionExpired: boolean,
  ) {
    super(message)
  }
}

export function toDataError(error: { message: string; code?: string }, status?: number) {
  const expired = status === 401 || error.code === 'PGRST301' || error.code === 'PGRST303' || /jwt expired/i.test(error.message)
  return new DataError(error.message, expired)
}

async function readTable(supabase: SupabaseClient, table: Table) {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error, status } = await supabase.from(table).select(COLUMNS[table].join(',')).order('id').range(from, from + PAGE - 1)
    if (error) throw toDataError(error, status)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

export async function loadDatabase(supabase: SupabaseClient): Promise<Database> {
  const tables = Object.keys(COLUMNS) as Table[]
  const [lists, inventory] = await Promise.all([Promise.all(tables.map((t) => readTable(supabase, t))), supabase.rpc('equipment_availability')])
  if (inventory.error) throw toDataError(inventory.error, inventory.status)
  return { ...Object.fromEntries(tables.map((t, i) => [t, lists[i]])), inventory: inventory.data ?? [] } as unknown as Database
}

export const PHOTO_BUCKET = 'employee-photos'

export async function signPhotos(supabase: SupabaseClient, paths: string[]) {
  const urls = new Map<string, string>()
  if (!paths.length) return urls
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60)
  for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
  return urls
}
