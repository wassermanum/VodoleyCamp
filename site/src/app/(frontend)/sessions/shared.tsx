import Link from 'next/link'
import type { ReactNode } from 'react'
import { FactIcon, SeasonArt, type Theme } from './season'

export function ProjectFacts({
  age,
  cost,
  pastYear,
  theme,
  children,
}: {
  age: string
  cost: string
  pastYear?: string
  theme?: Theme | null
  children?: ReactNode
}) {
  return (
    <dl className="session-facts">
      <div>
        <dt>
          <FactIcon name="age" />
          Возраст
        </dt>
        <dd>{age === 'Возраст уточняется' ? 'Уточняется' : age}</dd>
      </div>
      <div>
        <dt>
          <FactIcon name="cost" />
          {pastYear ? 'Стоимость в ' + pastYear + ' году' : 'Стоимость'}
        </dt>
        <dd>
          {cost === 'Стоимость уточняется' ? 'Уточняется' : cost}
          <SeasonArt theme={theme} part="token" />
        </dd>
      </div>
      {children}
    </dl>
  )
}

export function ProjectLinks({ theme, showLamp }: { theme?: Theme | null; showLamp?: boolean }) {
  return (
    <section className="session-parents">
      <SeasonArt theme={theme} part="letter" />
      <h2>Родителям{showLamp && <SeasonArt theme={theme} part="lamp" />}</h2>
      <nav className="subnav" aria-label="Информация для родителей">
        <Link href="/info">Условия и документы</Link>
        <Link href="/contact">Контакты</Link>
      </nav>
    </section>
  )
}
