import Link from 'next/link'
import { ProgramImage } from '../lists'
import { PageHead } from '../journal'
import type { Session } from '@/payload-types'
import { sessionDetails } from '@/lib/content/catalog'
import { dateText } from '../lists'
import { theme } from '@/themes/programs'
import { ProgramContent } from '../programs/details'
export function SessionDetails({ session: s }: { session: Session }) {
  if (!s.program || typeof s.program !== 'object') return <p>Программа пока недоступна.</p>
  const view = sessionDetails(s, new Date())
  const location = s.venue && typeof s.venue === 'object' ? s.venue : null
  const program = '/programs/' + s.program.slug
  const guides = s.guides?.flatMap((g) => (g && typeof g === 'object' ? [g] : []))
  return (
    <>
      <PageHead
        title={s.edition || s.program.title}
        intro={dateText(s.startDay) + ' — ' + dateText(s.endDay) + ' · ' + view.status}
        art={theme(s.program.themeKey).icon}
        back={program}
        backLabel="К программе"
      />
      <div className="travel-sheet">
        <div className="travel-image">
          <ProgramImage program={s.program} />
        </div>
        <div className="travel-copy">
          <h2>{s.dayCamp ? 'Дневная смена' : 'Паспорт заезда'}</h2>
          <dl className="session-facts">
            <div>
              <dt>Возраст</dt>
              <dd>
                {s.minAge}–{s.maxAge} лет
              </dd>
            </div>
            <div>
              <dt>Стоимость</dt>
              <dd>{view.priceText}</dd>
            </div>
            <div>
              <dt>Место</dt>
              <dd>
                {[s.venueTitle || location?.title, s.venueLocality || location?.locality]
                  .filter(Boolean)
                  .join(', ')}
              </dd>
            </div>
            {s.transfer && (
              <div>
                <dt>Трансфер</dt>
                <dd>{s.transfer}</dd>
              </div>
            )}
          </dl>
          {view.booking && (
            <a className="action" href={view.booking}>
              Записаться на заезд
            </a>
          )}
          {view.past && <Link href={program + '#dates'}>Другие даты программы</Link>}{' '}
          <Link href="/contact">Задать вопрос</Link>
        </div>
      </div>
      <section className="journal-section">
        <h2>О смене</h2>
        <p>{s.program.summary}</p>
      </section>
      <ProgramContent program={s.program} />
      {(
        [
          ['Что входит в стоимость', s.included],
          ['Размещение', s.accommodation],
          ['Распорядок дня', s.schedule],
          ['Как подготовиться', s.preparation],
          ['Скидки', view.discounts],
        ] as const
      ).map(
        ([label, body]) =>
          body && (
            <section key={label} className="reading">
              <h2>{label}</h2>
              <p>{body}</p>
            </section>
          ),
      )}
      {s.team?.some((t) => t.person && typeof t.person === 'object') && (
        <section>
          <h2>Команда заезда</h2>
          <ul>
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
        </section>
      )}
      {s.questions?.map((q) => (
        <details key={q.id}>
          <summary>{q.question}</summary>
          <p>{q.answer}</p>
        </details>
      ))}
      <section>
        <h2>Родителям</h2>
        {guides?.map((g) => (
          <p key={g.id}>
            <Link href={'/' + g.section + '/' + g.slug}>{g.title}</Link>
          </p>
        ))}
        <Link href="/parents">Все памятки</Link>
      </section>
    </>
  )
}
