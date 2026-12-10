import Link from 'next/link'
import { sessionDetails } from '@/lib/content/catalog'
import type { Program, Session } from '@/payload-types'

export const dateText = (date: string) => date.split('-').reverse().join('.')
export function SessionList({ rows, now }: { rows: Session[]; now: Date }) {
  return (
    <ul>
      {rows.map((s) => {
        const { status, priceText } = sessionDetails(s, now)
        return (
          <li key={s.id}>
            <Link href={'/sessions/' + s.id}>
              {typeof s.program === 'object' && s.program.title} · {dateText(s.startDay)} –{' '}
              {dateText(s.endDay)}
            </Link>{' '}
            · {s.minAge}–{s.maxAge} лет · {priceText} · {status}
          </li>
        )
      })}
    </ul>
  )
}
export function ProgramList({
  rows,
}: {
  rows: Pick<Program, 'id' | 'title' | 'slug' | 'summary'>[]
}) {
  return (
    <ul>
      {rows.map((p) => (
        <li key={p.id}>
          <Link href={'/programs/' + p.slug}>{p.title}</Link>
          <p>{p.summary}</p>
        </li>
      ))}
    </ul>
  )
}
