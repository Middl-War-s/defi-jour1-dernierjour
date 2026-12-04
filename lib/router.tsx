'use client'

// The subset of the react-router API used by the screens, on top of the Next.js router.

import NextLink from 'next/link'
import { useParams as useNextParams, usePathname, useRouter, useSearchParams as useNextSearchParams } from 'next/navigation'
import { useMemo, type ComponentProps, type ReactNode } from 'react'

type LinkProps = Omit<ComponentProps<typeof NextLink>, 'href'> & { to: string }

export function Link({ to, ...rest }: LinkProps) {
  return <NextLink href={to} {...rest} />
}

type NavLinkProps = Omit<LinkProps, 'className' | 'children'> & {
  end?: boolean
  className?: string | ((s: { isActive: boolean }) => string)
  children?: ReactNode | ((s: { isActive: boolean }) => ReactNode)
}

export function NavLink({ to, end, className, children, ...rest }: NavLinkProps) {
  const path = usePathname()
  const isActive = path === to || (!end && to !== '/' && path.startsWith(`${to}/`))
  return (
    <NextLink href={to} aria-current={isActive ? 'page' : undefined} {...rest} className={typeof className === 'function' ? className({ isActive }) : className}>
      {typeof children === 'function' ? children({ isActive }) : children}
    </NextLink>
  )
}

export function useNavigate() {
  const router = useRouter()
  return useMemo(
    () => (to: string | number, opts?: { replace?: boolean }) => {
      if (typeof to === 'number') router.back()
      else if (opts?.replace) router.replace(to)
      else router.push(to)
    },
    [router],
  )
}

export function useLocation() {
  return { pathname: usePathname() }
}

export function useParams() {
  return useNextParams() as { id?: string }
}

export function useSearchParams() {
  const params = useNextSearchParams()
  const path = usePathname()
  const router = useRouter()
  const current = useMemo(() => new URLSearchParams(params.toString()), [params])
  const set = (next: URLSearchParams | Record<string, string>, opts?: { replace?: boolean }) => {
    const query = new URLSearchParams(next).toString()
    const url = query ? `${path}?${query}` : path
    if (opts?.replace) router.replace(url, { scroll: false })
    else router.push(url, { scroll: false })
  }
  return [current, set] as const
}
