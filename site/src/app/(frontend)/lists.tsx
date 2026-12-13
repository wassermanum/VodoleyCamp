import { theme } from '@/themes/programs'
import Link from 'next/link'
import { sessionDetails, type SessionCard } from '@/lib/content/catalog'
import type { Program } from '@/payload-types'
import { Art } from './journal'
import { Photo } from './photos/album-list'
export const dateText = (date: string) => date.split('-').reverse().join('.')
export function SessionList({ rows, now }: { rows: SessionCard[]; now: Date }) {
  return (
    <ul className="schedule">
      {rows.map((s) => {
        const view = sessionDetails(s, now)
        const program = typeof s.program === 'object' && s.program ? s.program.title : null
        const location = [s.venueTitle, s.venueLocality].filter(Boolean).join(', ')
        return (
          <li key={s.id}>
            <Link href={'/sessions/' + s.id}>
              <span>
                {(s.edition || program) && (
                  <span className="session-name">{s.edition || program}</span>
                )}
                <time dateTime={s.startDay}>{dateText(s.startDay)}</time> —{' '}
                <time dateTime={s.endDay}>{dateText(s.endDay)}</time>
                {location && <small>{location}</small>}
              </span>
              <span>
                {s.minAge}–{s.maxAge} лет
                <small className={view.booking ? 'enrolling' : undefined}>{view.status}</small>
              </span>
              <strong>
                {view.priceText} <span aria-hidden="true">↗</span>
              </strong>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
type CardProgram = Pick<Program, 'id' | 'slug' | 'title' | 'summary' | 'cover' | 'themeKey'>
export function ProgramImage({
  program,
  priority = false,
}: {
  program: CardProgram
  priority?: boolean
}) {
  return program.cover && typeof program.cover === 'object' && program.cover.url ? (
    <Photo file={program.cover} size="card" priority={priority} />
  ) : (
    <Art name={theme(program.themeKey).cover} priority={priority} />
  )
}
export function ProgramList({ rows }: { rows: CardProgram[] }) {
  return (
    <div className="program-grid">
      {rows.map((p) => (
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
