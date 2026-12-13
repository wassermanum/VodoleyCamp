import { theme } from '@/themes/programs'
import Link from 'next/link'
import {
  sessionDetails,
  sessionTitle,
  type SessionCard,
  type SessionRow,
} from '@/lib/content/catalog'
import type { Program } from '@/payload-types'
import { Arrow, Art } from './journal'
import { Photo } from './photos/album-list'
export const dateText = (date: string) => date.split('-').reverse().join('.')
export function SessionList({ rows, now }: { rows: SessionCard[]; now: Date }) {
  return (
    <ul className="schedule">
      {rows.map((s) => {
        const view = sessionDetails(s, now)
        const location = [s.venueTitle, s.venueLocality].filter(Boolean).join(', ')
        return (
          <li key={s.id}>
            <Link href={'/sessions/' + s.id}>
              <span>
                <span className="session-name">{sessionTitle(s)}</span>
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
type CardProgram = Pick<Program, 'cover' | 'themeKey'>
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

const dateLabel = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export function SessionCards({
  rows,
  now,
  catalog = false,
  priority = false,
}: {
  rows: SessionRow[]
  now: Date
  catalog?: boolean
  priority?: boolean
}) {
  return (
    <ul className={catalog ? 'arrivals session-grid' : 'arrivals'}>
      {rows.map((row, index) => {
        const current = sessionDetails(row, now)
        return (
          <li key={row.id}>
            <Link href={'/sessions/' + row.id}>
              <div className="card-art" aria-hidden="true">
                <ProgramImage
                  program={row.program}
                  priority={priority && index === 0}
                  sizes={
                    catalog ? '(max-width: 700px) 96vw, 360px' : '(max-width: 540px) 96vw, 240px'
                  }
                />
              </div>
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
                <h3>{sessionTitle(row)}</h3>
                {catalog && row.venueTitle && <small>{row.venueTitle}</small>}
                <span>
                  {row.minAge}–{row.maxAge} лет ·{' '}
                  {current.past ? current.status : current.priceText}
                </span>
                {!current.past && <small>{current.status}</small>}
              </div>
              <Arrow />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
