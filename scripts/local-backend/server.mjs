// LOCAL TEST BACKEND — NOT FOR PRODUCTION.
// Emulates the small part of Supabase the app uses (password sign-in, PostgREST reads/updates,
// RPC calls, private storage) on top of the embedded database from db.mjs, so the app can run
// on a machine without Docker. Every request runs as the signed-in user with row-level security,
// exactly like the real stack; the real project is never contacted.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { createDb } from './db.mjs'

const ROOT = join(process.cwd(), '.local-db')
const ACCESS_TTL = 3600

// ------------------------------------------------------------------ keys
mkdirSync(ROOT, { recursive: true })
const SECRET_FILE = join(ROOT, 'jwt-secret')
if (!existsSync(SECRET_FILE)) writeFileSync(SECRET_FILE, randomBytes(32).toString('hex'))
const SECRET = readFileSync(SECRET_FILE, 'utf8').trim()

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
export function signJwt(payload) {
  const head = b64({ alg: 'HS256', typ: 'JWT' })
  const body = b64(payload)
  return `${head}.${body}.${createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url')}`
}
function verifyJwt(token) {
  const [head, body, sig] = String(token).split('.')
  if (!sig) return null
  const expected = createHmac('sha256', SECRET).update(`${head}.${body}`).digest()
  const given = Buffer.from(sig, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
  if (claims.exp && claims.exp < Date.now() / 1000) return { expired: true }
  return claims
}
export const ANON_KEY = signJwt({ role: 'anon', iss: 'local-test-backend' })
export const SERVICE_KEY = signJwt({ role: 'service_role', iss: 'local-test-backend' })

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`
}
function checkPassword(password, stored) {
  if (!stored) return false
  const [salt, hash] = stored.split(':')
  const a = scryptSync(password, salt, 32)
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

// ------------------------------------------------------------------ database
export const db = await createDb(join(ROOT, 'pg'))
await db.exec(`create table if not exists auth.refresh_tokens (token text primary key, user_id uuid not null, created_at timestamptz not null default now())`)

const IDENT = /^[a-z_][a-z0-9_]*$/

/** Runs fn in a transaction as the caller: anon, an authenticated user, or the service role. */
function asCaller(caller, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [caller.sub ?? ''])
    await tx.exec(`set local role ${caller.role === 'service_role' ? 'service_role' : caller.sub ? 'authenticated' : 'anon'}`)
    return fn(tx)
  })
}

// ------------------------------------------------------------------ http helpers
class HttpError extends Error {
  constructor(status, body) {
    super(body.message ?? body.msg ?? 'error')
    this.status = status
    this.body = body
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'access-control-allow-headers': 'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,range,range-unit,accept-profile,content-profile,x-upsert,cache-control',
  'access-control-expose-headers': 'content-range,x-supabase-api-version',
}

function send(res, status, body, headers = {}) {
  if (body === undefined || status === 204) {
    res.writeHead(status, { ...CORS, ...headers })
    return res.end()
  }
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...CORS, ...headers })
  res.end(buf)
}

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  return Buffer.concat(chunks)
}
const json = (buf) => (buf.length ? JSON.parse(buf.toString('utf8')) : {})

function caller(req) {
  const auth = req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.headers.apikey
  const claims = auth ? verifyJwt(auth) : null
  if (!claims) throw new HttpError(401, { code: 'PGRST301', message: 'Invalid JWT' })
  if (claims.expired) throw new HttpError(401, { code: 'PGRST303', message: 'JWT expired' })
  return claims
}

function pgError(e, who) {
  const denied = e.code === '42501'
  return new HttpError(denied ? (who.sub ? 403 : 401) : 400, { code: e.code ?? 'XX000', message: e.message, details: e.detail ?? null, hint: e.hint ?? null })
}

// ------------------------------------------------------------------ auth
async function userJson(id) {
  const { rows } = await db.query(`select id, email, raw_user_meta_data, raw_app_meta_data from auth.users where id = $1`, [id])
  const u = rows[0]
  if (!u) return null
  return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: { provider: 'email', ...u.raw_app_meta_data }, user_metadata: u.raw_user_meta_data, created_at: new Date().toISOString() }
}

async function session(userId) {
  const refresh = randomBytes(24).toString('base64url')
  await db.query(`insert into auth.refresh_tokens (token, user_id) values ($1, $2)`, [refresh, userId])
  const user = await userJson(userId)
  const exp = Math.floor(Date.now() / 1000) + ACCESS_TTL
  return { access_token: signJwt({ sub: userId, role: 'authenticated', aud: 'authenticated', email: user.email, exp }), token_type: 'bearer', expires_in: ACCESS_TTL, expires_at: exp, refresh_token: refresh, user }
}

const badLogin = () => new HttpError(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })

async function handleAuth(req, res, url, path) {
  if (path === '/token' && req.method === 'POST') {
    const body = json(await readBody(req))
    const grant = url.searchParams.get('grant_type')
    if (grant === 'password') {
      const { rows } = await db.query(`select id, password_hash from auth.users where lower(email) = lower($1)`, [String(body.email ?? '')])
      if (!rows[0] || !checkPassword(String(body.password ?? ''), rows[0].password_hash)) throw badLogin()
      return send(res, 200, await session(rows[0].id))
    }
    if (grant === 'refresh_token') {
      const { rows } = await db.query(`delete from auth.refresh_tokens where token = $1 returning user_id`, [String(body.refresh_token ?? '')])
      if (!rows[0]) throw new HttpError(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' })
      return send(res, 200, await session(rows[0].user_id))
    }
    throw new HttpError(400, { code: 400, error_code: 'unsupported_grant_type', msg: 'Unsupported grant type' })
  }
  if (path === '/signup') throw new HttpError(422, { code: 422, error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' })
  const who = caller(req)
  if (path === '/user' && req.method === 'GET') {
    const user = who.sub && (await userJson(who.sub))
    if (!user) throw new HttpError(401, { code: 401, error_code: 'no_authorization', msg: 'This endpoint requires a valid user token' })
    return send(res, 200, user)
  }
  if (path === '/logout' && req.method === 'POST') {
    if (who.sub) await db.query(`delete from auth.refresh_tokens where user_id = $1`, [who.sub])
    return send(res, 204)
  }
  throw new HttpError(404, { code: 404, msg: 'Not found' })
}

// ------------------------------------------------------------------ rest
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])

function parseValue(v) {
  if (v === 'null') return null
  return v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v
}

function where(url, params) {
  const parts = []
  for (const [col, raw] of url.searchParams) {
    if (RESERVED.has(col)) continue
    if (!IDENT.test(col)) throw new HttpError(400, { code: 'PGRST100', message: `bad column ${col}` })
    const dot = raw.indexOf('.')
    const op = raw.slice(0, dot)
    const val = raw.slice(dot + 1)
    if (op === 'eq' || op === 'neq') {
      params.push(parseValue(val))
      parts.push(`${col} ${op === 'eq' ? '=' : '<>'} $${params.length}`)
    } else if (op === 'is') {
      if (!['null', 'true', 'false'].includes(val)) throw new HttpError(400, { code: 'PGRST100', message: 'bad is filter' })
      parts.push(`${col} is ${val}`)
    } else if (op === 'in') {
      const items = val.replace(/^\(|\)$/g, '').split(',').map(parseValue)
      params.push(items)
      parts.push(`${col}::text = any($${params.length}::text[])`)
    } else throw new HttpError(400, { code: 'PGRST100', message: `unsupported operator ${op}` })
  }
  return parts.length ? `where ${parts.join(' and ')}` : ''
}

async function handleRest(req, res, url, path) {
  const who = caller(req)
  const rpc = path.match(/^\/rpc\/([a-z_]+)$/)
  if (rpc) {
    const name = rpc[1]
    const args = json(await readBody(req))
    const keys = Object.keys(args)
    if (keys.some((k) => !IDENT.test(k))) throw new HttpError(400, { code: 'PGRST100', message: 'bad argument' })
    const meta = (await db.query(`select p.proretset as set, p.prorettype::regtype::text as type from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 limit 1`, [name])).rows[0]
    if (!meta) throw new HttpError(404, { code: 'PGRST202', message: `Could not find the function public.${name}` })
    const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ')
    const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]))
    const sql = meta.set
      ? `select coalesce(json_agg(row_to_json(t)), '[]'::json) as data from public.${name}(${list}) t`
      : meta.type === 'void'
        ? `select public.${name}(${list})`
        : `select to_json(public.${name}(${list})) as data`
    try {
      const { rows } = await asCaller(who, (tx) => tx.query(sql, values))
      return meta.type === 'void' && !meta.set ? send(res, 204) : send(res, 200, rows[0].data)
    } catch (e) {
      throw pgError(e, who)
    }
  }

  const table = path.slice(1)
  if (!IDENT.test(table)) throw new HttpError(404, { code: 'PGRST205', message: 'Unknown table' })
  const params = []
  if (req.method === 'GET') {
    const cols = (url.searchParams.get('select') ?? '*').split(',').map((c) => c.trim())
    if (!cols.every((c) => c === '*' || IDENT.test(c))) throw new HttpError(400, { code: 'PGRST100', message: 'bad select' })
    const order = (url.searchParams.get('order') ?? '')
      .split(',')
      .filter(Boolean)
      .map((o) => {
        const [col, dir = 'asc'] = o.split('.')
        if (!IDENT.test(col) || !['asc', 'desc'].includes(dir)) throw new HttpError(400, { code: 'PGRST100', message: 'bad order' })
        return `${col} ${dir}`
      })
    const limit = Number(url.searchParams.get('limit') ?? 1000)
    const offset = Number(url.searchParams.get('offset') ?? 0)
    const sql = `select coalesce(json_agg(row_to_json(t)), '[]'::json) as data from (select ${cols.join(', ')} from public.${table} ${where(url, params)} ${order.length ? `order by ${order.join(', ')}` : ''} limit ${Math.min(limit, 1000) | 0} offset ${offset | 0}) t`
    try {
      const { rows } = await asCaller(who, (tx) => tx.query(sql, params))
      return send(res, 200, rows[0].data)
    } catch (e) {
      throw pgError(e, who)
    }
  }
  if (req.method === 'PATCH') {
    const patch = json(await readBody(req))
    const sets = Object.keys(patch).map((k) => {
      if (!IDENT.test(k)) throw new HttpError(400, { code: 'PGRST100', message: 'bad column' })
      params.push(patch[k] !== null && typeof patch[k] === 'object' ? JSON.stringify(patch[k]) : patch[k])
      return `${k} = $${params.length}`
    })
    if (!sets.length) return send(res, 204)
    try {
      await asCaller(who, (tx) => tx.query(`update public.${table} set ${sets.join(', ')} ${where(url, params)}`, params))
      return send(res, 204)
    } catch (e) {
      throw pgError(e, who)
    }
  }
  throw new HttpError(405, { code: 'PGRST105', message: 'Method not allowed' })
}

// ------------------------------------------------------------------ storage
const signObject = (bucket, name, exp) => createHmac('sha256', SECRET).update(`${bucket}/${name}:${exp}`).digest('base64url')

async function handleStorage(req, res, url, path) {
  const signGet = path.match(/^\/object\/sign\/([a-z0-9-]+)\/(.+)$/)
  if (signGet && req.method === 'GET') {
    const [, bucket, name] = signGet
    const [exp, sig] = String(url.searchParams.get('token') ?? '').split('.')
    if (!sig || Number(exp) < Date.now() / 1000 || sig !== signObject(bucket, decodeURIComponent(name), exp)) throw new HttpError(400, { statusCode: '400', error: 'InvalidSignature', message: 'Invalid signature' })
    const { rows } = await db.query(`select content, content_type from storage.objects where bucket_id = $1 and name = $2`, [bucket, decodeURIComponent(name)])
    if (!rows[0]) throw new HttpError(404, { statusCode: '404', error: 'not_found', message: 'Object not found' })
    res.writeHead(200, { ...CORS, 'content-type': rows[0].content_type ?? 'application/octet-stream', 'cache-control': 'private, max-age=3600' })
    return res.end(Buffer.from(rows[0].content))
  }
  const who = caller(req)
  const signMany = path.match(/^\/object\/sign\/([a-z0-9-]+)$/)
  if (signMany && req.method === 'POST') {
    const bucket = signMany[1]
    const { expiresIn = 3600, paths = [] } = json(await readBody(req))
    const visible = await asCaller(who, async (tx) => (await tx.query(`select name from storage.objects where bucket_id = $1 and name = any($2::text[])`, [bucket, paths])).rows.map((r) => r.name))
    const exp = Math.floor(Date.now() / 1000) + Number(expiresIn)
    return send(
      res,
      200,
      paths.map((p) => (visible.includes(p) ? { path: p, error: null, signedURL: `/object/sign/${bucket}/${encodeURIComponent(p)}?token=${exp}.${signObject(bucket, p, exp)}` } : { path: p, error: 'Either the object does not exist or you do not have access to it', signedURL: null })),
    )
  }
  const remove = path.match(/^\/object\/([a-z0-9-]+)$/)
  if (remove && req.method === 'DELETE') {
    const { prefixes = [] } = json(await readBody(req))
    const { rows } = await asCaller(who, (tx) => tx.query(`delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name`, [remove[1], prefixes]))
    return send(res, 200, rows)
  }
  const upload = path.match(/^\/object\/([a-z0-9-]+)\/(.+)$/)
  if (upload && req.method === 'POST') {
    const [, bucket, name] = upload
    const raw = await readBody(req)
    let content = raw
    let type = req.headers['content-type'] ?? 'application/octet-stream'
    if (type.startsWith('multipart/form-data')) {
      const form = await new Request('http://local/', { method: 'POST', headers: { 'content-type': type }, body: raw }).formData()
      const file = [...form.values()].find((v) => typeof v !== 'string')
      if (!file) throw new HttpError(400, { statusCode: '400', error: 'invalid', message: 'No file' })
      content = Buffer.from(await file.arrayBuffer())
      type = file.type || 'application/octet-stream'
    }
    if (content.length > 2 * 1024 * 1024) throw new HttpError(413, { statusCode: '413', error: 'too_large', message: 'The object exceeded the maximum allowed size' })
    try {
      await asCaller(who, (tx) => tx.query(`insert into storage.objects (bucket_id, name, content_type, content) values ($1, $2, $3, $4)`, [bucket, decodeURIComponent(name), type, content]))
    } catch (e) {
      throw new HttpError(403, { statusCode: '403', error: 'Unauthorized', message: e.message })
    }
    return send(res, 200, { Key: `${bucket}/${name}`, path: name })
  }
  throw new HttpError(404, { statusCode: '404', error: 'not_found', message: 'Not found' })
}

// ------------------------------------------------------------------ server
export function startServer(port = 54321) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`)
    try {
      if (req.method === 'OPTIONS') return send(res, 204)
      if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url, url.pathname.slice(8))
      if (url.pathname.startsWith('/rest/v1')) return await handleRest(req, res, url, url.pathname.slice(8))
      if (url.pathname.startsWith('/storage/v1')) return await handleStorage(req, res, url, url.pathname.slice(11))
      throw new HttpError(404, { message: 'Not found' })
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, e.body)
      console.error(e)
      return send(res, 500, { message: 'Internal error' })
    }
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)))
}

// The database job (reminders, overdue alerts) runs every 10 minutes, as pg_cron would.
export function startAutomations() {
  const run = () => db.query('select run_automations()').catch((e) => console.error('run_automations failed:', e.message))
  void run()
  return setInterval(run, 10 * 60 * 1000)
}
