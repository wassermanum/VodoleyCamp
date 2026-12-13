import { communityList } from '@/lib/content/community'
import { seasons } from '@/lib/content/calendar'
import Link from 'next/link'
import { globalContent, listGuides } from '@/lib/content/editorial'
import { listPrograms, nextSessions } from '@/lib/content/catalog'
import { listAlbums } from '@/lib/content/photos'
import { AlbumList, Photo } from './photos/album-list'
import { Pictures } from './attachments'
import { ProgramList, SessionList } from './lists'
import { Art, ArrowLink, SectionHead } from './journal'
export const dynamic = 'force-dynamic'
export const metadata = { alternates: { canonical: '/' } }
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
  const cover = home.cover && typeof home.cover === 'object' ? home.cover : null
  const banner = cover?.width && cover.height && cover.width / cover.height > 2.25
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
          <ArrowLink button href={rows.length ? '#upcoming' : '/programs'}>
            {rows.length ? 'Ближайшие заезды' : 'Смотреть смены'}
          </ArrowLink>
        </div>
        <figure className="postcard">
          <div className={banner ? 'postcard-art wide-banner' : 'postcard-art'}>
            {cover?.url ? (
              <Photo file={cover} size="large" priority />
            ) : (
              <Art
                name="lake"
                priority
                alt="Рисованная открытка с палатками и лодкой у лесного озера"
              />
            )}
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
        <section className="journal-section" id="upcoming">
          <SectionHead
            title="Ближайшие заезды"
            href="/programs#filter"
            action="Подобрать по возрасту"
          />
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
        <div className="empty">
          <p>Новые даты пока не объявлены.</p>
          <Link href="/contact">Уточнить сроки в лагере</Link>
        </div>
      )}
      {!!programs.docs.length && (
        <section className="journal-section">
          <SectionHead title="Программы смен" href="/programs" action="Все программы" />
          <ProgramList rows={ordered.length ? ordered : programs.docs.slice(0, 6)} />
        </section>
      )}
      {!!home.highlights?.length && (
        <section className="journal-section">
          <SectionHead title="О лагере" href="/about" action="Подробнее" />
          <div className="home-facts">
            {home.highlights.map((item) => (
              <div key={item.id}>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
          <Pictures files={home.images} />
          {home.about && (
            <details className="reading">
              <summary>Выезды на школьные каникулы</summary>
              <p>{home.about}</p>
            </details>
          )}
        </section>
      )}
      {news?.docs.length ? (
        <section className="journal-section">
          <SectionHead title="Новости" href="/news" action="Все новости" />
          <ul className="news-list">
            {news.docs.slice(0, 3).map(
              (n) =>
                'publishedAt' in n && (
                  <li key={n.id}>
                    <time dateTime={n.publishedAt}>
                      {new Date(n.publishedAt).toLocaleDateString('ru-RU', {
                        timeZone: 'Europe/Moscow',
                      })}
                    </time>
                    <Link href={'/news/' + n.slug}>{n.title}</Link>
                  </li>
                ),
            )}
          </ul>
        </section>
      ) : null}
      {!!albums.docs.length && (
        <section className="journal-section">
          <SectionHead title="Фотодневник" href="/photos" action="Все альбомы" />
          <AlbumList albums={albums.docs.slice(0, 3)} />
        </section>
      )}
      <section className="parents-strip">
        <Art name="envelope" />
        <div>
          <h2>Перед поездкой</h2>
          <p>Памятки для родителей, условия поездки и документы.</p>
        </div>
        <div>
          {guides.docs.slice(0, 2).map((p) => (
            <Link className="line-link" key={p.id} href={'/parents/' + p.slug}>
              {p.title} <span aria-hidden="true">↗</span>
            </Link>
          ))}
          {guides.docs.length > 2 && (
            <Link className="line-link" href="/parents">
              Все памятки
            </Link>
          )}
          <Link className="line-link" href="/info">
            Условия и документы
          </Link>
          <Link className="line-link" href="/contact">
            Задать вопрос
          </Link>
        </div>
      </section>
    </>
  )
}
