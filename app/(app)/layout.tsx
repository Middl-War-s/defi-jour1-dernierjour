import type { ReactNode } from 'react'
import { AppProviders } from '../../components/Providers'

// Every page depends on the signed-in user.
export const dynamic = 'force-dynamic'

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppProviders>{children}</AppProviders>
}
