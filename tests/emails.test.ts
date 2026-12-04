// The e-mail route with Supabase and SMTP replaced by fakes: nothing is sent, no database is touched.
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  notifications: [] as Record<string, unknown>[],
  profiles: [] as { id: string; email: string | null }[],
  profilesError: null as { message: string } | null,
  updates: [] as Record<string, unknown>[],
  mails: [] as Record<string, string>[],
  transports: [] as Record<string, unknown>[],
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: async () => ({ error: null }),
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ order: async () => ({ data: fake.notifications, error: null }) }),
        in: async () => (table === 'profiles' && fake.profilesError ? { data: null, error: fake.profilesError } : { data: fake.profiles, error: null }),
      }),
      update: (values: Record<string, unknown>) => ({
        eq: async () => {
          fake.updates.push(values)
          return { error: null }
        },
      }),
    }),
  }),
}))

vi.mock('nodemailer', () => ({
  default: {
    createTransport: (options: Record<string, unknown>) => {
      fake.transports.push(options)
      return {
        sendMail: async (mail: Record<string, string>) => {
          fake.mails.push(mail)
          return {}
        },
      }
    },
    getTestMessageUrl: () => (fake.transports.at(-1)?.host === 'ethereal.test' ? 'https://ethereal.test/preview' : false),
  },
}))

import { POST } from '../app/api/emails/route'

const call = (secret = 'cron-test') => POST(new NextRequest('http://localhost/api/emails', { method: 'POST', headers: { authorization: `Bearer ${secret}` } }))

function configure(prefix: 'ETHEREAL' | 'BREVO') {
  vi.stubEnv(`${prefix}_SMTP_HOST`, `${prefix.toLowerCase()}.test`)
  vi.stubEnv(`${prefix}_SMTP_PORT`, '587')
  vi.stubEnv(`${prefix}_SMTP_USER`, `box@${prefix.toLowerCase()}.test`)
  vi.stubEnv(`${prefix}_SMTP_PASS`, 'not-a-secret')
  vi.stubEnv(`${prefix}_MAIL_FROM`, `${prefix} <from@test.local>`)
}

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'cron-test')
  vi.stubEnv('EMAIL_PROVIDER', undefined)
  fake.notifications = [{ id: 'n1', recipient_id: 'u1', type: 'info', title: 'Title', body: 'a <b> & c', data: null, email_status: 'a_envoyer' }]
  fake.profiles = [{ id: 'u1', email: 'real@test.local' }]
  fake.profilesError = null
  fake.updates = []
  fake.mails = []
  fake.transports = []
})
afterEach(() => vi.unstubAllEnvs())

describe('e-mail route', () => {
  it('refuses a missing or wrong CRON_SECRET', async () => {
    expect((await call('wrong')).status).toBe(401)
    expect(fake.mails).toHaveLength(0)
  })

  it('uses Ethereal by default and sends to its test mailbox', async () => {
    configure('ETHEREAL')
    const res = await call()
    expect(res.status).toBe(200)
    expect(fake.transports[0].host).toBe('ethereal.test')
    expect(fake.mails[0]).toMatchObject({ from: 'ETHEREAL <from@test.local>', to: 'box@ethereal.test', text: 'a <b> & c', html: '<p>a &lt;b&gt; &amp; c</p>' })
    expect(fake.updates).toEqual([{ email_status: 'envoye', email_preview_url: 'https://ethereal.test/preview' }])
  })

  it('sends to the address in profiles with Brevo', async () => {
    vi.stubEnv('EMAIL_PROVIDER', 'brevo')
    configure('BREVO')
    await call()
    expect(fake.transports[0].host).toBe('brevo.test')
    expect(fake.mails[0]).toMatchObject({ from: 'BREVO <from@test.local>', to: 'real@test.local' })
    expect(fake.updates).toEqual([{ email_status: 'envoye', email_preview_url: null }])
  })

  it('marks a recipient without a profile address as failed', async () => {
    configure('ETHEREAL')
    fake.profiles = []
    await call()
    expect(fake.mails).toHaveLength(0)
    expect(fake.updates).toEqual([{ email_status: 'erreur' }])
  })

  it('leaves notifications pending when the addresses cannot be read', async () => {
    configure('ETHEREAL')
    fake.profilesError = { message: 'permission denied for table profiles' }
    expect((await call()).status).toBe(500)
    expect(fake.updates).toHaveLength(0)
  })

  it('leaves notifications pending when the provider is not configured', async () => {
    vi.stubEnv('EMAIL_PROVIDER', 'brevo')
    const res = await call()
    expect(res.status).toBe(500)
    expect((await res.json()).error).toContain('BREVO_SMTP_HOST')
    expect(fake.updates).toHaveLength(0)
  })
})
