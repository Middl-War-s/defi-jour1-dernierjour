import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'FläktGroup · De jour 1 à Dernier jour',
  description: 'FläktGroup · De jour 1 à Dernier jour — du premier au dernier jour.',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
}

export const viewport: Viewport = { themeColor: '#1A2A33', width: 'device-width', initialScale: 1 }

// Applies the saved theme before the first paint (device preference only, no data).
const THEME_BOOTSTRAP = `try{var t=JSON.parse(localStorage.getItem('fg-lifecycle-ui')||'{}');var p=t.theme||'system';if(p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');var l=localStorage.getItem('fg-lang');if(l==='en')document.documentElement.lang='en'}catch(e){}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
