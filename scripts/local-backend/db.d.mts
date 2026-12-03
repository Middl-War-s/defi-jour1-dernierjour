/* eslint-disable @typescript-eslint/no-explicit-any */
import type { PGlite, Transaction } from '@electric-sql/pglite'

export function applyMigrations(db: PGlite): Promise<void>
export function createDb(dataDir?: string): Promise<PGlite>
export function createUser(db: PGlite, user: { email: string; name: string; role?: string | null; passwordHash?: string | null; metaRole?: string }): Promise<string>
export function asUser<T>(db: PGlite, userId: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T>
export function rpc<T = any>(db: PGlite, userId: string | null, name: string, args?: Record<string, unknown>): Promise<{ rows: T[] }>
