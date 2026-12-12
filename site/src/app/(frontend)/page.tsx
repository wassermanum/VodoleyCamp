import { communityList } from '@/lib/content/community'
import { seasons } from '@/lib/content/calendar'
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
  const [rows, home, programs, albums, guides, news] = await Promise.all([
    nextSessions(now),
    globalContent('homepage'),
    listPrograms(),
    listAlbums(),
    listGuides(1),
    communityList('news', 1),
  ])
  const ids = home.featured?.filter(Boolean).map((p) => (typeof p === 'number' ? p : p.id)) ?? []
  const featured = ids.length ? (await listPrograms(1, ids)).docs : []
  const ordered = ids.flatMap((id) => featured.filter((p) => p.id === id))
  const title = home.title || 'Каникулы с историей'
  return (
    <>
      <section className="opening">
        <div className="opening-copy">
          <p className="eyebrow">
            <span /> Тематические смены
          </p>
          <h1>{title}</h1>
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
      {rows.length ? (
        <section className="journal-section">
          <h2>Ближайшие заезды</h2>
          <SessionList rows={rows} now={now} />
          <nav className="subnav" aria-label="Сезоны">
            {[
              ...new Map(
                rows.map((s) => [
                  s.startDay.slice(0, 4) + '/' + s.season,
                  seasons[s.season] + ' ' + s.startDay.slice(0, 4),
                ]),
              ),
            ].map(([path, label]) => (
              <Link key={path} href={'/seasons/' + path}>
                {label}
              </Link>
            ))}
          </nav>
        </section>
      ) : (
        <p>Новые даты пока не объявлены.</p>
      )}
      <section className="journal-section">
        <SectionHead title="Программы смен" href="/programs" action="Все программы" />
        <ProgramList rows={ordered.length ? ordered : programs.docs.slice(0, 6)} />
      </section>
      {news?.docs.length ? (
        <section className="journal-section">
          <SectionHead title="Новости" href="/news" action="Все новости" />
          {news.docs.slice(0, 3).map(
            (n) =>
              'slug' in n &&
              'title' in n && (
                <p key={n.id}>
                  <Link href={'/news/' + n.slug}>{n.title}</Link>
                </p>
              ),
          )}
        </section>
      ) : null}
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
