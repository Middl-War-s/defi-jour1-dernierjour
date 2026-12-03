import type { ReactNode } from 'react'
import { PublicProviders } from '../../components/Providers'

export const dynamic = 'force-dynamic'

export default function SignInLayout({ children }: { children: ReactNode }) {
  return <PublicProviders>{children}</PublicProviders>
}
