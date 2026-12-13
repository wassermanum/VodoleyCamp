import Link from 'next/link'
import { ProgramImage, dateText } from '../lists'
import { PageHead } from '../journal'
import type { Session } from '@/payload-types'
import { sessionDetails } from '@/lib/content/catalog'
import { theme } from '@/themes/programs'
import { ProgramContent } from '../programs/details'
import { isCalendarDay, seasons } from '@/lib/content/calendar'
import { listAlbums } from '@/lib/content/photos'
import { AlbumList } from '../photos/album-list'
import { FactIcon, SeasonArt, SeasonHeader, seasonalTheme } from './season'
export async function SessionDetails({ session: s }: { session: Session }) {
  if (!s.program || typeof s.program !== 'object') return <p>Программа пока недоступна.</p>
  if (!isCalendarDay(s.startDay) || !isCalendarDay(s.endDay) || s.endDay < s.startDay)
    return <p>Проверьте даты начала и окончания заезда.</p>
  const view = sessionDetails(s, new Date())
  const location = s.venue && typeof s.venue === 'object' ? s.venue : null
  const place = [s.venueTitle || location?.title, s.venueLocality || location?.locality]
    .filter(Boolean)
    .join(', ')
  const year = s.startDay.slice(0, 4)
  const albums = await listAlbums({ session: { equals: s.id } })
  const program = '/programs/' + s.program.slug
  const guides = s.guides?.flatMap((g) => (g && typeof g === 'object' ? [g] : []))
  const design = seasonalTheme(s.sessionTheme)
  const page = (
    <>
      {design ? (
        <SeasonHeader
          theme={design}
          session={s}
          title={s.edition && s.edition !== s.program.summary ? s.edition : s.program.title}
          program={program}
          status={view.status}
        />
      ) : (
        <PageHead
          title={s.edition || s.program.title}
          intro={dateText(s.startDay) + ' — ' + dateText(s.endDay) + ' · ' + view.status}
          art={theme(s.program.themeKey).icon}
          back={program}
          backLabel="К программе"
        />
      )}
      <div className="travel-sheet">
        <div className="travel-image">
          <ProgramImage
            program={s.program}
            priority
            sizes={design ? '(max-width: 740px) 100vw, 1100px' : undefined}
          />
        </div>
        <div className="travel-copy">
          <h2>{s.dayCamp ? 'Дневная смена' : 'Паспорт заезда'}</h2>
          <dl className="session-facts">
            <div>
              <dt>{design && <FactIcon name="age" />}Возраст</dt>
              <dd>
                {s.minAge}–{s.maxAge} лет
              </dd>
            </div>
            <div>
              <dt>
                {design && <FactIcon name="cost" />}
                {view.past ? 'Стоимость в ' + year + ' году' : 'Стоимость'}
              </dt>
              <dd>{view.priceText}</dd>
            </div>
            {place && (
              <div>
                <dt>{design && <FactIcon name="place" />}Место</dt>
                <dd>
                  {location && !view.past ? (
                    <Link href={'/venues?venue=' + location.id + '#venue-' + location.id}>
                      {place}
                    </Link>
                  ) : (
                    place
                  )}
                </dd>
              </div>
            )}
            {s.transfer && (
              <div>
                <dt>{design && <FactIcon name="bus" />}Трансфер</dt>
                <dd>{s.transfer}</dd>
              </div>
            )}
          </dl>
          <div className="session-actions">
            {view.booking ? (
              <a className="action" href={view.booking}>
                Записаться на заезд
              </a>
            ) : (
              <Link href={program + '#dates'}>
                {s.program.archived ? 'Архив заездов' : 'Другие даты программы'}
              </Link>
            )}
            <Link className={design && !view.booking ? 'action' : undefined} href="/contact">
              Задать вопрос
            </Link>
            {design && <SeasonArt theme={design} part="friend" />}
          </div>
        </div>
      </div>
      <section className="journal-section session-about">
        <h2>О смене</h2>
        <p>{s.program.summary}</p>
        <nav className="subnav" aria-label="Программа и сезон">
          <Link href={program}>{s.program.title}</Link>
          {s.season && (
            <Link href={'/seasons/' + year + '/' + s.season}>
              {seasons[s.season]} {year}
            </Link>
          )}
        </nav>
      </section>
      <ProgramContent
        program={s.program}
        storyArt={design && <SeasonArt theme={design} part="sprig" />}
      />
      {(
        [
          ['Что входит в стоимость', s.included],
          ['Размещение', s.accommodation],
          ['Распорядок дня', s.schedule],
          ['Как подготовиться', s.preparation],
          ['Скидки', s.enrollment === 'cancelled' ? null : view.discounts],
        ] as const
      ).map(
        ([label, body]) =>
          body && (
            <section key={label} className="reading">
              <h2>{label}</h2>
              {label === 'Скидки' && s.discountUntil && (
                <small>
                  Действуют по <time dateTime={s.discountUntil}>{dateText(s.discountUntil)}</time>{' '}
                  включительно
                </small>
              )}
              <p>{body}</p>
            </section>
          ),
      )}
      {s.team?.some((t) => t.person && typeof t.person === 'object') && (
        <section>
          <h2>Команда заезда</h2>
          <ul className="team-list">
            {s.team.map(
              ({ person, id, role }) =>
                person &&
                typeof person === 'object' && (
                  <li key={id}>
                    {person.slug ? (
                      <Link href={'/team/' + person.slug}>{person.name}</Link>
                    ) : (
                      person.name
                    )}{' '}
                    · {role}
                    {person.bio && <p>{person.bio}</p>}
                  </li>
                ),
            )}
          </ul>
          <Link href="/team">Команда лагеря</Link>
        </section>
      )}
      {!!s.questions?.length && (
        <section>
          <h2>Частые вопросы</h2>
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
          <h2>Фото этого заезда</h2>
          <AlbumList albums={albums.docs} />
          {albums.hasNextPage && <Link href={'/photos?session=' + s.id}>Все альбомы заезда</Link>}
        </section>
      )}
      <section className="session-parents">
        {design && <SeasonArt theme={design} part={s.program.legend ? 'air' : 'sprig'} />}
        <h2>Родителям</h2>
        {guides?.map((g) => (
          <p key={g.id}>
            <Link href={'/' + g.section + '/' + g.slug}>{g.title}</Link>
          </p>
        ))}
        <nav className="subnav" aria-label="Подготовка к поездке">
          <Link href="/parents">Все памятки</Link>
          <Link href="/info">Условия и документы</Link>
          <Link href="/contact">Контакты лагеря</Link>
        </nav>
      </section>
    </>
  )
  return design ? (
    <div className="season-page wrap" data-session-theme={design}>
      {page}
    </div>
  ) : (
    page
  )
}
