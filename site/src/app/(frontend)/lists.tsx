import {
  ageLabel,
  courseAge,
  courseFee,
  courseTitle,
  placesLabel,
  projectPeriod,
} from '@/lib/content/calendar'
import { cityProjects, cityCourses, nextSessions } from '@/lib/content/catalog'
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
                {projectPeriod(s)}
                {location && <small>{location}</small>}
              </span>
              <span>
                {ageLabel(s.minAge, s.maxAge)}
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
  expandable = false,
}: {
  program: CardProgram
  priority?: boolean
  sizes?: string
  expandable?: boolean
}) {
  return program.cover && typeof program.cover === 'object' && program.cover.url ? (
    <Photo
      file={program.cover}
      size="card"
      sizes={sizes}
      priority={priority}
      expandable={expandable}
    />
  ) : (
    <Art name={theme(program.themeKey).cover} priority={priority} />
  )
}

type CityCourse = Awaited<ReturnType<typeof cityProjects>>['courses'][number]
export function ProjectCards({
  rows,
  courses = [],
  now,
  catalog = false,
  priority = false,
}: {
  rows: SessionRow[]
  courses?: CityCourse[]
  now: Date
  catalog?: boolean
  priority?: boolean
}) {
  const sizes = catalog ? '(max-width: 700px) 96vw, 360px' : '(max-width: 540px) 96vw, 240px'
  const projects = [
    ...rows.map((row, i) => {
      const view = sessionDetails(row, now)
      return {
        href: '/sessions/' + row.id,
        title: sessionTitle(row),
        period: projectPeriod(row),
        ages: row.minAge != null ? ageLabel(row.minAge, row.maxAge) : null,
        price: row.price != null ? view.priceText : null,
        status: view.status,
        venue: catalog ? row.venueTitle : null,
        image: <ProgramImage program={row.program} priority={priority && i === 0} sizes={sizes} />,
      }
    }),
    ...courses.map((course, i) => {
      const photo = course.images?.find((f) => typeof f === 'object' && f.url)
      const eager = priority && !rows.length && i === 0
      return {
        href: '/courses/' + course.slug,
        title: courseTitle(course),
        period: course.period?.trim() || 'Анонс',
        ages: course.groups?.length ? courseAge(course) : null,
        price: course.fee ? courseFee(course) : null,
        status: placesLabel(course.remainingPlaces),
        venue: null,
        image: photo ? (
          <Photo file={photo} priority={eager} size="card" sizes={sizes} />
        ) : (
          <Art name={i % 2 ? 'plane' : 'compass'} className="project-sketch" priority={eager} />
        ),
      }
    }),
  ]
  return (
    <ul className={catalog ? 'arrivals session-grid' : 'arrivals'}>
      {projects.map((p) => (
        <li key={p.href}>
          <Link href={p.href}>
            <div className="card-art" aria-hidden="true">
              {p.image}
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
                {p.period}
              </span>
              <h3>{p.title}</h3>
              {p.venue && <small>{p.venue}</small>}
              {(p.ages || p.price) && <span>{[p.ages, p.price].filter(Boolean).join(' · ')}</span>}
              <small>
                {!p.ages && !p.price && p.status === placesLabel(null)
                  ? 'Условия участия уточняются'
                  : p.status}
              </small>
            </div>
            <Arrow />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export async function UpcomingProjects({ now }: { now: Date }) {
  const [rows, city] = await Promise.all([nextSessions(now), cityCourses(6)])
  // Dated projects have priority. Leave room for regular city activities.
  const next = rows.slice(0, city.length ? 4 : 6)
  const courses = city.slice(0, 6 - next.length)
  return next.length || courses.length ? (
    <ProjectCards now={now} rows={next} courses={courses} />
  ) : (
    <p>
      Готовим новые проекты. <Link href="/contact">Уточнить даты</Link>
    </p>
  )
}
