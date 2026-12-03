'use client'

import type { ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import { ToastProvider } from './ui'
import { LangBoundary, LangProvider } from '../lib/i18n'
import { StoreProvider } from '../lib/store'
import { AppShell } from './layout/AppShell'

/** Signed-in application: language, toasts, data store and the shell around every page. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LangProvider>
        <ToastProvider>
          <StoreProvider>
            <LangBoundary>
              <AppShell>{children}</AppShell>
            </LangBoundary>
          </StoreProvider>
        </ToastProvider>
      </LangProvider>
    </MotionConfig>
  )
}

/** Signed-out pages only need the language and the motion preference. */
export function PublicProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LangProvider>
        <LangBoundary>{children}</LangBoundary>
      </LangProvider>
    </MotionConfig>
  )
}
