import { tr } from '../lib/i18n/t'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  Circle,
  CircleDashed,
  Clock,
  Flame,
  Hourglass,
  Loader,
  Lock,
  Minus,
  PackageCheck,
  PackageSearch,
  PauseCircle,
  ShoppingCart,
  Truck,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react'
import type { EquipmentRequestStatus, EquipmentStatus, Priority, TaskStatus } from '../lib/types'
import type { OffboardingStatus, OnboardingStatus } from '../lib/workflow'
import { Badge } from './ui'

export function TaskStatusBadge({ status, overdue }: { status: TaskStatus; overdue?: boolean }) {
  if (overdue) return <Badge tone="danger" icon={AlertTriangle}>{tr('Overdue')}</Badge>
  switch (status) {
    case 'done':
      return <Badge tone="success" icon={CheckCircle2}>{tr('Completed')}</Badge>
    case 'in_progress':
      return <Badge tone="info" icon={Loader}>{tr('In progress')}</Badge>
    case 'pending_approval':
      return <Badge tone="warning" icon={Hourglass}>{tr('Pending approval')}</Badge>
    case 'rejected':
      return <Badge tone="danger" icon={XCircle}>{tr('Rejected')}</Badge>
    default:
      return <Badge tone="neutral" icon={Circle}>{tr('To do')}</Badge>
  }
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const map = {
    urgent: { tone: 'danger' as const, icon: Flame, label: tr('Urgent') },
    high: { tone: 'warning' as const, icon: ArrowUp, label: tr('High') },
    medium: { tone: 'brand' as const, icon: Minus, label: tr('Medium') },
    low: { tone: 'neutral' as const, icon: ArrowDown, label: tr('Low') },
  }[priority]
  return (
    <Badge tone={map.tone} icon={map.icon}>
      <span className="sr-only">{tr('Priority:')}{' '}</span>
      {map.label}
    </Badge>
  )
}

export const EQUIPMENT_STATUS_LABEL: Record<EquipmentStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  assigned: 'Assigned',
  unavailable: 'Unavailable',
  maintenance: 'In maintenance',
}

export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  const map = {
    available: { tone: 'success' as const, icon: CheckCircle2 },
    reserved: { tone: 'accent' as const, icon: Lock },
    assigned: { tone: 'brand' as const, icon: UserCheck },
    unavailable: { tone: 'danger' as const, icon: Ban },
    maintenance: { tone: 'warning' as const, icon: Wrench },
  }[status]
  return <Badge tone={map.tone} icon={map.icon}>{tr(EQUIPMENT_STATUS_LABEL[status])}</Badge>
}

export const REQUEST_STATUS_LABEL: Record<EquipmentRequestStatus, string> = {
  requested: 'Awaiting inventory check',
  reserved: 'Reserved',
  assigned: 'Assigned',
  unavailable: 'Unavailable',
  waiting_approval: 'Waiting for approval',
  purchase_approved: 'Purchase requested · approved',
  purchase_rejected: 'Purchase rejected',
}

export function RequestStatusBadge({ status }: { status: EquipmentRequestStatus }) {
  const map = {
    requested: { tone: 'neutral' as const, icon: PackageSearch },
    reserved: { tone: 'accent' as const, icon: Lock },
    assigned: { tone: 'success' as const, icon: PackageCheck },
    unavailable: { tone: 'danger' as const, icon: Ban },
    waiting_approval: { tone: 'warning' as const, icon: ShoppingCart },
    purchase_approved: { tone: 'info' as const, icon: Truck },
    purchase_rejected: { tone: 'danger' as const, icon: XCircle },
  }[status]
  return <Badge tone={map.tone} icon={map.icon}>{tr(REQUEST_STATUS_LABEL[status])}</Badge>
}

export function OnboardingStatusBadge({ status }: { status: OnboardingStatus }) {
  switch (status) {
    case 'completed':
      return <Badge tone="success" icon={CheckCircle2}>{tr('Validated')}</Badge>
    case 'waiting':
      return <Badge tone="warning" icon={Clock}>{tr('Waiting')}</Badge>
    case 'paused':
      return <Badge tone="warning" icon={PauseCircle}>{tr('Paused')}</Badge>
    case 'not_started':
      return <Badge tone="neutral" icon={CircleDashed}>{tr('Request sent')}</Badge>
    default:
      return <Badge tone="info" icon={Loader}>{tr('In progress')}</Badge>
  }
}

export function OffboardingStatusBadge({ status }: { status: OffboardingStatus }) {
  switch (status) {
    case 'completed':
      return <Badge tone="success" icon={CheckCircle2}>{tr('Completed')}</Badge>
    case 'awaiting_closure':
      return <Badge tone="warning" icon={Hourglass}>{tr('Awaiting closure')}</Badge>
    case 'scheduled':
      return <Badge tone="accent" icon={Clock}>{tr('Scheduled')}</Badge>
    default:
      return <Badge tone="info" icon={Loader}>{tr('In progress')}</Badge>
  }
}
