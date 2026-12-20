import Link from 'next/link'
import { ProgramImage, dateText } from '../lists'
import { PageHead } from '../journal'
import type { Session } from '@/payload-types'
import { sessionDetails, sessionTitle } from '@/lib/content/catalog'
import { theme } from '@/themes/programs'
import { ProgramContent } from '../programs/details'
import { ageLabel, localDay, projectPeriod, projectYear, validPeriod } from '@/lib/content/calendar'
import { listAlbums } from '@/lib/content/photos'
import { VenueContent } from './gallery'
import { Photo, AlbumList } from '../photos/album-list'
import { FactIcon, SeasonArt, SeasonHeader, Trail, seasonalTheme } from './season'
import { ProjectFacts, ProjectLinks } from './shared'

export async function SessionDetails({ session: s }: { session: Session }) {
  if (!s.program || typeof s.program !== 'object') return <p>Программа пока недоступна.</p>
  if (!validPeriod(s)) return <p>Проверьте период проведения проекта.</p>
  const now = new Date()
  const view = sessionDetails(s, now)
  const location = s.venue && typeof s.venue === 'object' ? s.venue : null
  // Keep the address as it was for historical trips. Upcoming trips follow changes to the venue.
  const venueTitle = (view.past && s.venueTitle) || location?.title || s.venueTitle
  const locality = (view.past && s.venueLocality) || location?.locality || s.venueLocality
  const place = [venueTitle, locality].filter(Boolean).join(', ')
  const year = projectYear(s)
  const program = s.program
  const albums = await listAlbums({
    or: [
      { session: { equals: s.id } },
      { and: [{ program: { equals: program.id } }, { session: { exists: false } }] },
    ],
  })
  const title = sessionTitle(s)
  const services = s.includedItems?.length
    ? s.includedItems.map((item) => item.text)
    : s.included?.split(/\n+/)
  const roster =
    s.team?.flatMap(({ person, role }) =>
      person && typeof person === 'object' ? [{ person, role }] : [],
    ) ?? []
  const offers = s.loyaltyOffers?.filter((item) => item.text?.trim()) ?? []
  const loyalty =
    s.loyaltyEnabled &&
    s.enrollment !== 'cancelled' &&
    (view.past || !s.discountUntil || s.discountUntil >= localDay(now, s.timeZone)) &&
    (offers.length > 0 || s.discounts)
  const timetable = s.schedule?.split(/\n+/).filter(Boolean) ?? []
  const design = seasonalTheme(s.sessionTheme)
  const page = (
    <>
      {design ? (
        <SeasonHeader theme={design} session={s} title={title} status={view.status} />
      ) : (
        <PageHead
          title={title}
          intro={projectPeriod(s) + ' · ' + view.status}
          art={theme(s.program.themeKey).icon}
          back={s.dayCamp ? '/sessions#city' : '/sessions#trips'}
          backLabel="Наши проекты"
        />
      )}
      <div className="travel-sheet">
        <div className="travel-image">
          <ProgramImage
            program={s.program}
            priority
            expandable
            sizes={design ? '(max-width: 740px) 100vw, 1100px' : undefined}
          />
        </div>
        <div className="travel-copy">
          <SeasonArt theme={design} part="canopy" />
          <h2>{s.dayCamp ? 'Дневная смена' : 'Паспорт проекта'}</h2>
          <ProjectFacts
            age={ageLabel(s.minAge, s.maxAge)}
            cost={view.priceText}
            pastYear={view.past ? year : undefined}
            theme={design}
          >
            {place && (
              <div>
                <dt>
                  <FactIcon name="place" />
                  Место
                </dt>
                <dd>{location ? <a href="#venue">{place}</a> : place}</dd>
              </div>
            )}
            {s.transfer && (
              <div>
                <dt>
                  <FactIcon name="bus" />
                  Трансфер
                </dt>
                <dd>{s.transfer}</dd>
              </div>
            )}
          </ProjectFacts>
          <div className="session-actions">
            {view.booking ? (
              <a className="action" href={view.booking}>
                Записаться
              </a>
            ) : (
              <a href="#program">О программе</a>
            )}
            <Link className={view.booking ? undefined : 'action'} href="/contact">
              Задать вопрос
              <SeasonArt theme={design} part="friend" />
            </Link>
          </div>
        </div>
      </div>
      {!!services?.length && (
        <section className="trip-included">
          <h2>
            Что входит в стоимость
            {design && (
              <>
                <Trail />
                <SeasonArt theme={design} part="pack" />
              </>
            )}
          </h2>
          <ul>
            {services.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}
      <ProgramContent program={program} edition={s.edition} theme={design} />
      {(location || s.accommodation || s.meals || place) && (
        <section className="trip-venue" id="venue">
          <p className="eyebrow">Место проведения</p>
          <h2>{venueTitle || 'Размещение'}</h2>
          {locality && <p>{locality}</p>}
          <VenueContent
            theme={design}
            venue={location}
            accommodation={s.accommodation}
            meals={s.meals}
            showCover
          />
        </section>
      )}
      {!!roster.length && (
        <section className="trip-team">
          <h2>
            Команда проекта
            <SeasonArt theme={design} part="pair" />
          </h2>
          <ul>
            {roster.map(({ person, role }, i) => {
              const card = (
                <>
                  <Photo file={person.portrait} size="card" sizes="(max-width:640px) 42vw, 220px" />
                  <span>{person.name}</span>
                  <small>{role}</small>
                </>
              )
              return (
                <li key={person.id + '-' + i}>
                  {person.slug ? <Link href={'/team/' + person.slug}>{card}</Link> : card}
                </li>
              )
            })}
          </ul>
          <Link href="/team">
            Наша команда
            <SeasonArt theme={design} part="bird" />
          </Link>
        </section>
      )}
      {loyalty && (
        <section className="trip-loyalty">
          <SeasonArt theme={design} part="gift" />
          <h2>Программа лояльности</h2>
          {view.past && <p>Условия на момент проведения проекта</p>}
          {!!offers.length && (
            <ul>
              {offers.map((offer, i) => (
                <li key={offer.id ?? i}>{offer.text}</li>
              ))}
            </ul>
          )}
          {s.discounts && <p>{s.discounts}</p>}
          {s.discountUntil && (
            <small>
              Срок действия до <time dateTime={s.discountUntil}>{dateText(s.discountUntil)}</time>{' '}
              включительно
            </small>
          )}
        </section>
      )}
      {!!timetable.length && (
        <section>
          <h2 className="trip-day-heading">
            Распорядок дня
            <SeasonArt theme={design} part="lamp" />
          </h2>
          <ol className="trip-timetable">
            {timetable.map((line, i) => {
              const match = line.match(/^(\d{1,2}[:.]\d{2}(?:\s*[-–—]\s*\d{1,2}[:.]\d{2})?)\s+(.+)/)
              return (
                <li key={i}>
                  {match ? (
                    <>
                      <strong>{match[1]}</strong>
                      <span>{match[2]}</span>
                    </>
                  ) : (
                    line
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      )}
      {s.preparation && (
        <section className="reading">
          <h2>
            Как подготовиться
            <SeasonArt theme={design} part="token" />
          </h2>
          <p>{s.preparation}</p>
        </section>
      )}
      {!!s.questions?.length && (
        <section>
          <h2>
            Частые вопросы
            <SeasonArt theme={design} part="air" />
          </h2>
          {s.questions.map((q) => (
            <details key={q.id}>
              <summary>{q.question}</summary>
              <p>{q.answer}</p>
            </details>
          ))}
        </section>
      )}
      {!!albums.docs.length && (
        <section>
          <h2 className="trip-diary-heading">
            Фотодневник
            <SeasonArt theme={design} part={program.gallery?.length ? 'breeze' : 'camera'} />
          </h2>
          <AlbumList albums={albums.docs} />
          {albums.hasNextPage && <Link href={'/photos?program=' + program.slug}>Все альбомы</Link>}
        </section>
      )}
      <ProjectLinks theme={design} showLamp={!timetable.length} />
    </>
  )
  return design ? (
    <div className="trip season-page wrap" data-session-theme={design}>
      {page}
    </div>
  ) : (
    <div className="trip">{page}</div>
  )
}
