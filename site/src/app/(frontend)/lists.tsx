import { theme } from '@/themes/programs'
import Link from 'next/link'
import { sessionDetails, type SessionCard } from '@/lib/content/catalog'
import type { Program } from '@/payload-types'
import { Arrow, Art } from './journal'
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
  sizes,
}: {
  program: CardProgram
  priority?: boolean
  sizes?: string
}) {
  return program.cover && typeof program.cover === 'object' && program.cover.url ? (
    <Photo file={program.cover} size="card" sizes={sizes} priority={priority} />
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

const dateLabel = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export function Upcoming({
  rows,
  programs,
  now,
}: {
  rows: SessionCard[]
  programs: CardProgram[]
  now: Date
}) {
  return (
    <ul className="arrivals">
      {rows.map((row) => {
        const current = sessionDetails(row, now)
        const related = typeof row.program === 'object' ? row.program : null
        const program = programs.find((p) => p.id === (related?.id ?? row.program))
        const title = related?.title || row.edition
        return (
          <li key={row.id}>
            <Link href={'/sessions/' + row.id}>
              {program && (
                <div className="card-art">
                  <ProgramImage program={program} />
                </div>
              )}
              <div className="arrival-copy">
                <span className="period">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="18" height="16" rx="3" />
                    <path d="M3 10h18M8 3v4M16 3v4" />
                  </svg>
                  {dateLabel.formatRange(new Date(row.startDay), new Date(row.endDay))}
                </span>
                <h3>{title}</h3>
                {row.edition &&
                  row.edition !== title &&
                  !row.edition.toLowerCase().includes(title?.toLowerCase() ?? '') && (
                    <p>{row.edition}</p>
                  )}
                <span>
                  {row.minAge}–{row.maxAge} лет · {current.priceText}
                </span>
                <small>{current.status}</small>
              </div>
              <Arrow />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
