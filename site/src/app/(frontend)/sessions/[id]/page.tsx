import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSession, sessionDetails } from '@/lib/content/catalog'
import { dateText } from '../../lists'
export const dynamic = 'force-dynamic'
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) notFound()
  const s = await getSession(Number(id))
  if (!s || typeof s.program !== 'object') notFound()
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
      {view.booking && <a href={view.booking}>Записаться на заезд</a>}
    </>
  )
}
