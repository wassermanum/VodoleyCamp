import { ProgramImage } from '../lists'
import { PageHead } from '../journal'
import type { Session } from '@/payload-types'
import { sessionDetails } from '@/lib/content/catalog'
import { dateText } from '../lists'
export function SessionDetails({ session: s }: { session: Session }) {
  if (!s.program || typeof s.program !== 'object') return <p>Программа пока недоступна.</p>
  const view = sessionDetails(s, new Date())
  return (
    <>
      <PageHead
        title={s.program.title}
        intro={dateText(s.startDay) + ' — ' + dateText(s.endDay) + ' · ' + view.status}
        art={s.program.themeKey === 'wizard-school' ? 'snitch' : 'compass'}
        back={'/programs/' + s.program.slug}
        backLabel="К программе"
      />

      <div className="travel-sheet">
        <div className="travel-image">
          <ProgramImage program={s.program} />
        </div>
        <div className="travel-copy">
          <h2>Паспорт заезда</h2>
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
            {typeof s.venue === 'object' && (
              <div>
                <dt>База</dt>
                <dd>
                  {s.venue.title}, {s.venue.locality}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
      {s.transfer && (
        <section>
          <h2>Трансфер</h2>
          <p>{s.transfer}</p>
        </section>
      )}
      {s.accommodation && (
        <section>
          <h2>Размещение</h2>
          <p>{s.accommodation}</p>
        </section>
      )}
      {Boolean(s.team?.length) && (
        <section>
          <h2>Команда заезда</h2>
          <ul>
            {s.team?.map((row) =>
              typeof row.person === 'object' && row.person ? (
                <li key={row.id}>
                  <strong>{row.person.name}</strong> · {row.role}
                  {row.person.bio && <p>{row.person.bio}</p>}
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}
      {view.booking && <a href={view.booking}>Записаться на заезд</a>}
    </>
  )
}
