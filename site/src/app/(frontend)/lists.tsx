import Link from 'next/link'
import { sessionDetails } from '@/lib/content/catalog'
import type { Program, Session } from '@/payload-types'
import { Art } from './journal'
import { Photo } from './photos/album-list'
export const dateText = (date: string) => date.split('-').reverse().join('.')
export function SessionList({ rows, now }: { rows: Session[]; now: Date }) {
  return (
    <ul className="schedule">
      {rows.map((s) => {
        const view = sessionDetails(s, now)
        return (
          <li key={s.id}>
            <Link href={'/sessions/' + s.id}>
              <span>
                {typeof s.program === 'object' && s.program.title}
                <small>
                  {dateText(s.startDay)} — {dateText(s.endDay)}
                </small>
              </span>
              <span>
                {s.minAge}–{s.maxAge} лет<small>{view.status}</small>
              </span>
              <strong>{view.priceText} ↗</strong>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
type CardProgram = Pick<Program, 'id' | 'slug' | 'title' | 'summary' | 'cover' | 'themeKey'>
export function ProgramImage({ program }: { program: CardProgram }) {
  return program.cover && typeof program.cover === 'object' ? (
    <Photo file={program.cover} size="card" />
  ) : (
    <Art name={program.themeKey === 'wizard-school' ? 'owl-study' : 'lake'} alt="" />
  )
}
export function ProgramList({ rows }: { rows: CardProgram[] }) {
  const sorted = [...rows].sort(
    (a, b) => Number(b.themeKey === 'wizard-school') - Number(a.themeKey === 'wizard-school'),
  )
  return (
    <div className="program-grid">
      {sorted.map((p) => (
        <Link className="program-card" key={p.id} href={'/programs/' + p.slug}>
          <div className="card-art">
            <ProgramImage program={p} />
          </div>
          <div className="card-caption">
            <h3>{p.title}</h3>
            <span aria-hidden="true">↗</span>
          </div>
          <p>{p.summary}</p>
        </Link>
      ))}
    </div>
  )
}
