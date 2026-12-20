'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef } from 'react'

const parents: Record<string, string> = {
  seasons: '/sessions',
  courses: '/sessions',
  videos: '/photos',
  team: '/about',
  venues: '/about',
  news: '/about',
  info: '/about',
  parents: '/about',
}

export function MainMenu({ links }: { links: { label: string; path: string }[] }) {
  const path = usePathname()
  // An explicit CMS link to a subsection takes precedence over its parent.
  const section =
    links.find((item) => item.path === path)?.path ??
    links.find((item) => path.startsWith(item.path + '/'))?.path ??
    parents[path.split('/')[1]]
  const menu = useRef<HTMLDetailsElement>(null)
  function close() {
    if (menu.current) menu.current.open = false
  }
  const items = links.map(({ label, path: href }, i) => {
    const current = path === href ? 'page' : section === href ? 'location' : undefined
    return (
      <Link key={i} href={href} aria-current={current} onClick={close}>
        {label}
      </Link>
    )
  })
  return (
    <>
      <nav className="main-links" aria-label="Основное меню">
        {items}
      </nav>
      <details
        ref={menu}
        className="compact-menu"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) close()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            close()
            e.currentTarget.querySelector('summary')?.focus()
          }
        }}
      >
        <summary>
          Меню
          <svg
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
        </summary>
        <nav aria-label="Основное меню">{items}</nav>
      </details>
    </>
  )
}
