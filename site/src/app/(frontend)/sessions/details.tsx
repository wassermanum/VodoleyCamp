import Link from 'next/link'
import type { Session } from '@/payload-types'
import { sessionDetails } from '@/lib/content/catalog'
import { dateText } from '../lists'
export function SessionDetails({ session: s }: { session: Session }) {
  if (!s.program || typeof s.program !== 'object') return <p>Программа пока недоступна.</p>
  const view = sessionDetails(s, new Date())
  return (
    <>
      <h1>
        {s.program.title} · {dateText(s.startDay)} – {dateText(s.endDay)}
      </h1>
      <Link href={'/programs/' + s.program.slug}>О программе</Link>
      <p>{view.status}</p>
      <dl>
        <dt>Возраст</dt>
        <dd>
          {s.minAge}–{s.maxAge} лет
        </dd>
        <dt>Стоимость</dt>
        <dd>{view.priceText}</dd>
        {typeof s.venue === 'object' && (
          <>
            <dt>База</dt>
            <dd>
              {s.venue.title}, {s.venue.locality}
            </dd>
          </>
        )}
      </dl>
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
