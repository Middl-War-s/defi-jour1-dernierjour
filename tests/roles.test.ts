// What each role is offered in the interface, and who appears in the departure form.
import { describe, expect, it } from 'vitest'
import { departureCandidates } from '../lib/selectors'
import type { AppState, Employee } from '../lib/types'
import { can, notStartedYet } from '../lib/workflow'

describe('creating employee requests and departures', () => {
  it.each(['employee.create', 'onboarding.create', 'offboarding.create'] as const)('%s belongs to HR only', (p) => {
    expect(can('hr', p)).toBe(true)
    for (const role of ['admin', 'it', 'manager'] as const) expect(can(role, p)).toBe(false)
  })

  it('keeps the other HR actions available to the administrator', () => {
    for (const p of ['employee.edit', 'onboarding.pause', 'retention.manage', 'account.approve'] as const) expect(can('admin', p)).toBe(true)
  })
})

describe('departure form', () => {
  const person = (id: string, extra: Partial<Employee> = {}) => ({ id, status: 'active', startDate: '2026-01-05', ...extra }) as Employee
  const state = {
    employees: [
      person('settled'),
      person('arriving', { status: 'onboarding', startDate: '2027-01-04' }),
      person('leaving', { status: 'offboarding' }),
      person('staff', { staff: 'hr' }),
    ],
    offboarding: [{ employeeId: 'leaving' }],
  } as unknown as AppState

  it('lists every employee without a departure file, arrivals included', () => {
    expect(departureCandidates(state).map((e) => e.id)).toEqual(['settled', 'arriving'])
  })

  it('blocks only a current arrival whose start date is still ahead', () => {
    const today = '2026-12-04'
    expect(notStartedYet(person('a', { arrivalOpen: true, startDate: '2027-01-04' }), today)).toBe(true)
    expect(notStartedYet(person('b', { arrivalOpen: true, startDate: today }), today)).toBe(false)
    expect(notStartedYet(person('c', { status: 'onboarding', startDate: '2027-01-04' }), today)).toBe(false)
  })
})
