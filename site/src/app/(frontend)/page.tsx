import Link from 'next/link'
import { globalContent, listGuides } from '@/lib/content/editorial'
import { listPrograms, nextSessions } from '@/lib/content/catalog'
import { listAlbums } from '@/lib/content/photos'
import { AlbumList } from './photos/album-list'
import { ProgramList, SessionList } from './lists'
import { Art, ArrowLink, SectionHead } from './journal'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const now = new Date()
  const [rows, home, programs, albums, guides] = await Promise.all([
    nextSessions(now),
    globalContent('homepage'),
    listPrograms(),
    listAlbums(),
    listGuides(1),
  ])
  const title = home.title || 'Каникулы с историей'
  return (
    <>
      <section className="opening">
        <div className="opening-copy">
          <p className="eyebrow">
            <span /> Тематические смены
          </p>
          <h1>
            {title === 'Каникулы с историей' ? (
              <>
                Каникулы
                <br />
                <em>с историей.</em>
              </>
            ) : (
              title
            )}
          </h1>
          <p className="lead">
            {home.intro ||
              'Игры, мастерские и долгие вечера у костра. Здесь каждая смена становится отдельной историей.'}
          </p>
          <ArrowLink button href="/programs">
            Смотреть смены
          </ArrowLink>
        </div>
        <figure className="postcard">
          <div className="postcard-art">
            <Art
              name="lake"
              priority
              alt="Рисованная открытка с палатками и лодкой у лесного озера"
            />
          </div>
          <figcaption>
            <span>Из лагерного дневника</span>
            <span aria-hidden="true">∼ Водолей</span>
          </figcaption>
          <div className="seal" aria-hidden="true">
            <b>ВОДОЛЕЙ</b>
            <span>☀</span>
            <b>ПОЧТА</b>
          </div>
        </figure>
      </section>
      <section className="journal-section">
        <SectionHead title="Программы смен" href="/programs" action="Все программы" />
        <ProgramList rows={programs.docs} />
      </section>
      {rows.length > 0 && (
        <section className="journal-section">
          <h2>Ближайшие заезды</h2>
          <SessionList rows={rows} now={now} />
        </section>
      )}
      <section className="journal-section">
        <SectionHead title="Фотодневник" href="/photos" action="Все альбомы" />
        <AlbumList albums={albums.docs.slice(0, 3)} />
      </section>
      <section className="parents-strip">
        <Art name="envelope" />
        <div>
          <h2>Перед поездкой</h2>
          <p>Что положить в рюкзак и о чём поговорить дома.</p>
        </div>
        <div>
          {guides.docs.slice(0, 2).map((p) => (
            <Link className="line-link" key={p.id} href={'/parents/' + p.slug}>
              {p.title} ↗
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
