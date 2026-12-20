import Link from 'next/link'
import type { Course } from '@/payload-types'
import {
  courseAge,
  courseFee,
  courseTitle,
  placesLabel,
  validBookingURL,
} from '@/lib/content/calendar'
import { PageHead } from '../journal'
import { TripGallery } from './gallery'
import { FactIcon } from './season'
import { ProjectFacts, ProjectLinks } from './shared'

function CourseStory({ body }: { body: string }) {
  const paragraphs = body.trim().split(/(?:\r?\n){2,}/)
  return (
    <section className="trip-program" id="program">
      <div className="trip-heading">
        <h2>О программе</h2>
      </div>
      {paragraphs.map((text, i) => {
        const lines = text.split(/\r?\n/)
        if (lines.every((line) => /^[•-]\s+/.test(line))) {
          return (
            <ul className="trip-activities" key={i}>
              {lines.map((line, j) => (
                <li key={j}>{line.slice(1).trim()}</li>
              ))}
            </ul>
          )
        }
        return <p key={i}>{text}</p>
      })}
    </section>
  )
}

export function CourseDetails({ course }: { course: Course }) {
  const groups = course.groups ?? []
  const places = placesLabel(course.remainingPlaces)
  const booking = course.remainingPlaces !== 0 && validBookingURL(course.url) && course.url
  const locations = [...new Set(groups.map((group) => group.location?.trim()).filter(Boolean))]
  const separateAges = new Set(groups.map((group) => group.ages?.trim())).size > 1
  const schedule = groups
    .map(({ schedule, ages, location }) =>
      [schedule, separateAges && ages, locations.length > 1 && location]
        .filter(Boolean)
        .join(' · '),
    )
    .filter(Boolean)

  return (
    <div className="trip city-project">
      <PageHead
        title={courseTitle(course)}
        intro={[course.period, places].filter(Boolean).join(' · ')}
        art="compass"
        back="/sessions#city"
        backLabel="Наши проекты"
      />
      <div className="travel-sheet">
        <TripGallery title="Фото проекта" files={course.images} priority />
        <div className="travel-copy">
          <h2>Паспорт проекта</h2>
          <ProjectFacts age={courseAge(course)} cost={courseFee(course)}>
            {!!schedule.length && (
              <div>
                <dt>
                  <FactIcon name="date" />
                  Расписание
                </dt>
                <dd>{schedule.join('\n')}</dd>
              </div>
            )}
            {locations.length === 1 && (
              <div>
                <dt>
                  <FactIcon name="place" />
                  Место
                </dt>
                <dd>{locations[0]}</dd>
              </div>
            )}
          </ProjectFacts>
          <div className="session-actions">
            {booking ? (
              <a className="action" href={booking}>
                Записаться
              </a>
            ) : course.body?.trim() ? (
              <a href="#program">О программе</a>
            ) : null}
            <Link href="/contact" className={booking ? undefined : 'action'}>
              Задать вопрос
            </Link>
          </div>
        </div>
      </div>
      {course.body?.trim() && <CourseStory body={course.body} />}
      <ProjectLinks />
    </div>
  )
}
