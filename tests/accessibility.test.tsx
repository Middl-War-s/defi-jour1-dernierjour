// @vitest-environment jsdom
// Accessibility rules that can be checked without a browser: colour contrast of the design
// tokens, and the keyboard / screen-reader behaviour of the shared interface components.
import { readFileSync } from 'node:fs'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Field, Input, Modal, PageHeader, PageTitle, Segmented, Textarea, ToastProvider, useToast } from '../components/ui'

// exit animations never finish without a real browser: remove elements as soon as React does
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), AnimatePresence: ({ children }: { children: ReactNode }) => children }))

// ---------------------------------------------------------------- contrast
const css = readFileSync('app/globals.css', 'utf8').replace(/\r\n/g, '\n')
const tokens = (selector: string) => Object.fromEntries([...css.match(new RegExp(`\\n${selector} \\{([\\s\\S]*?)\\n\\}`))![1].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const rgba = (v: string) => {
  if (v.startsWith('#')) return [...[1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)), 1]
  const n = v.match(/[\d.]+/g)!.map(Number)
  return [n[0], n[1], n[2], n[3] ?? 1]
}
const over = (fg: number[], bg: number[]) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1)
const luminance = (c: number[]) => c.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a: number[], b: number[]) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const light = tokens(':root')
const themes = { light, dark: { ...light, ...tokens('\\.dark') } }

describe.each(Object.entries(themes))('contrast, %s theme', (_, t) => {
  const surface = rgba(t.surface)
  const check = (fg: string, bg: string, minimum: number) => {
    expect(t[fg], `--${fg} is defined`).toBeDefined()
    const background = over(rgba(t[bg]), surface)
    expect(ratio(over(rgba(t[fg]), background), background), `--${fg} on --${bg}`).toBeGreaterThanOrEqual(minimum)
  }

  it('keeps every text colour at 4.5:1', () => {
    for (const bg of ['surface', 'bg', 'surface-2', 'surface-3']) for (const fg of ['text', 'text-2', 'text-3']) check(fg, bg, 4.5)
    for (const s of ['success', 'warning', 'danger', 'info', 'accent']) {
      check(s, 'surface', 4.5)
      check(s, `${s}-soft`, 4.5)
    }
  })

  it('keeps form control borders at 3:1', () => {
    for (const bg of ['surface', 'surface-2']) check('input-border', bg, 3)
  })
})

// ---------------------------------------------------------------- components
let root: Root
let host: HTMLDivElement
const render = (node: ReactNode) => act(() => root.render(node))
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeAll(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ??= ((query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never
})
beforeEach(() => {
  vi.useFakeTimers()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

describe('dialog', () => {
  const dialog = (title: string) => (
    // a new onClose on every render, as the pages do
    <Modal open onClose={() => {}} title={title}>
      <Input id="first" />
      <Textarea id="second" />
    </Modal>
  )

  it('keeps the focus where the user put it when the page refreshes', async () => {
    await render(dialog('A'))
    await wait(100)
    expect(document.activeElement?.id).toBe('first')
    act(() => document.getElementById('second')!.focus())
    await render(dialog('B'))
    await wait(100)
    expect(document.activeElement?.id).toBe('second')
  })

  it('closes on Escape with the latest handler', async () => {
    const old = vi.fn()
    const latest = vi.fn()
    await render(<Modal open onClose={old} title="A" />)
    await render(<Modal open onClose={latest} title="A" />)
    act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    expect(old).not.toHaveBeenCalled()
    expect(latest).toHaveBeenCalledOnce()
  })
})

describe('form field', () => {
  it('announces a required field, its hint and its error', async () => {
    await render(
      <Field label="Name" htmlFor="name" required hint="As on the contract">
        <Input id="name" />
      </Field>,
    )
    const input = () => document.getElementById('name')!
    expect(input().getAttribute('aria-required')).toBe('true')
    expect(document.getElementById(input().getAttribute('aria-describedby')!)!.textContent).toBe('As on the contract')

    await render(
      <Field label="Name" htmlFor="name" required error="Enter a name">
        <Input id="name" />
      </Field>,
    )
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(input().getAttribute('aria-describedby')!)!.textContent).toContain('Enter a name')
  })
})

describe('messages', () => {
  function Push() {
    const toast = useToast()
    return (
      <>
        <button id="ok" onClick={() => toast({ tone: 'success', title: 'Saved' })} />
        <button id="ko" onClick={() => toast({ tone: 'danger', title: 'Failed' })} />
      </>
    )
  }

  it('keeps errors until dismissed and lets confirmations expire', async () => {
    await render(
      <ToastProvider>
        <Push />
      </ToastProvider>,
    )
    act(() => document.getElementById('ok')!.click())
    act(() => document.getElementById('ko')!.click())
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Failed')
    await wait(30_000)
    expect(host.textContent).not.toContain('Saved')
    expect(host.textContent).toContain('Failed')
  })
})

describe('page structure', () => {
  it('names the browser tab after the page, even if the framework resets it', async () => {
    await render(<PageHeader title="Equipment" />)
    expect(document.title).toBe('Equipment · FläktGroup')
    await act(async () => {
      document.title = 'reset'
      await Promise.resolve()
    })
    expect(document.title).toBe('Equipment · FläktGroup')
    await render(<PageTitle title="Nora Test" />)
    expect(document.title).toBe('Nora Test · FläktGroup')
  })

  it('exposes view filters as pressed buttons', async () => {
    await render(<Segmented label="View" value="a" onChange={() => {}} options={[{ value: 'a', label: 'All' }, { value: 'b', label: 'Late' }]} />)
    expect(host.querySelector('[role="tab"], [role="tablist"]')).toBeNull()
    expect([...host.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  })
})
