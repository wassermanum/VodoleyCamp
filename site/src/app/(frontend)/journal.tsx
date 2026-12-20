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
      src={'/journal/' + name + (name === 'plane' ? '.svg' : '.webp')}
      width={name === 'lake' || name === 'owl-study' ? 1200 : 240}
      height={name === 'lake' || name === 'owl-study' ? 800 : 240}
      alt={alt}
      preload={priority}
      unoptimized
    />
  )
}
export function Brand({ priority = false }: { priority?: boolean }) {
  return (
    <Link className="brand" href="/" aria-label="Детский лагерь Водолей — главная">
      <Image
        src="/journal/vodoleycamp.png"
        alt="VODOLEYCAMP"
        width={2051}
        height={767}
        unoptimized
        preload={priority}
      />
    </Link>
  )
}

export function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="arrow"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      <path d={back ? 'M20 12H4m7-7-7 7 7 7' : 'M4 12h16m-7-7 7 7-7 7'} />
    </svg>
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
      <Arrow />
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
