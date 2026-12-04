// Embedded Postgres (PGlite) with the minimum of Supabase it needs, for tests and
// local runs without Docker. NOT a production component.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations')

const BOOTSTRAP = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text,
  raw_user_meta_data jsonb not null default '{}',
  raw_app_meta_data jsonb not null default '{}'
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean not null default false);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null,
  content_type text, content bytea, unique (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated;
`

export async function applyMigrations(db) {
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
    } catch (e) {
      throw new Error(`Migration ${file} failed: ${e.message}`)
    }
  }
}

export async function createDb(dataDir) {
  const db = new PGlite(dataDir)
  await db.waitReady
  const { rows } = await db.query(`select to_regclass('public.app_settings') is not null as ready`)
  if (!rows[0].ready) {
    await db.exec(BOOTSTRAP)
    await applyMigrations(db)
  }
  return db
}

export async function createUser(db, { email, name, role, passwordHash = null, metaRole }) {
  const { rows } = await db.query(
    'insert into auth.users (email, password_hash, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4) returning id',
    [email, passwordHash, JSON.stringify({ full_name: name, ...(metaRole ? { role: metaRole } : {}) }), JSON.stringify(role ? { role } : {})],
  )
  return rows[0].id
}

/** Runs fn inside a transaction as an authenticated Supabase user (RLS applies). */
export function asUser(db, userId, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return fn(tx)
  })
}

/** Calls a public function with named arguments, as the given user. */
export function rpc(db, userId, name, args = {}) {
  const keys = Object.keys(args)
  if (!/^[a-z_]+$/.test(name) || keys.some((k) => !/^[a-z_]+$/.test(k))) throw new Error('Invalid function call')
  const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ')
  const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]))
  return asUser(db, userId, async (tx) => (await tx.query(`select * from public.${name}(${list})`, values)))
}
