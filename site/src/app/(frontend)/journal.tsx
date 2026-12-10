import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

export function Art({
  name,
  alt = '',
  className = '',
  priority = false,
}: {
  name: string
  alt?: string
  className?: string
  priority?: boolean
}) {
  return (
    <Image
      className={className}
      src={'/journal/' + name + '.webp'}
      width={name === 'lake' || name === 'owl-study' ? 1200 : 240}
      height={name === 'lake' || name === 'owl-study' ? 800 : 240}
      alt={alt}
      priority={priority}
      unoptimized
    />
  )
}
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Детский лагерь Водолей — главная">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <b>≋</b>
      </span>
      <span>
        Водолей<small>детский лагерь</small>
      </span>
    </Link>
  )
}
export function ArrowLink({
  href,
  children,
  button = false,
}: {
  href: string
  children: ReactNode
  button?: boolean
}) {
  return (
    <Link className={button ? 'action' : 'arrow-link'} href={href}>
      {children}
      <span aria-hidden="true">↗</span>
    </Link>
  )
}
export function PageHead({
  title,
  intro,
  art,
  back,
  backLabel,
}: {
  title: string
  intro?: string
  art: string
  back?: string
  backLabel?: string
}) {
  return (
    <header className="page-head">
      {back && (
        <Link className="back" href={back}>
          ← {backLabel}
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        <Art name={art} className="head-spot" />
      </div>
      {intro && <p>{intro}</p>}
    </header>
  )
}
export function SectionHead({
  title,
  href,
  action,
}: {
  title: string
  href: string
  action: string
}) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      <ArrowLink href={href}>{action}</ArrowLink>
    </div>
  )
}
