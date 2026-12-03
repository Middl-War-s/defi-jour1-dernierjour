import { BarChart3, Bell, History, LayoutDashboard, Laptop, ListChecks, Settings, UserMinus, UserPlus, Users, type LucideIcon } from 'lucide-react'
import type { Role } from '../../lib/types'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  roles?: Role[]
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/onboarding', label: 'Onboarding', icon: UserPlus },
  { to: '/offboarding', label: 'Offboarding', icon: UserMinus },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/equipment', label: 'IT Equipment', icon: Laptop },
  { to: '/tasks', label: 'Tasks & Approvals', icon: ListChecks },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/history', label: 'Activity History', icon: History, roles: ['hr', 'it', 'admin'] },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]
