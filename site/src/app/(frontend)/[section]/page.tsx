import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { communityList } from '@/lib/content/community'
import { listGuides, listDocuments, globalContent } from '@/lib/content/editorial'
import { pageNumber, sessionLinks } from '@/lib/content/catalog'
import { VenueContent } from '../sessions/gallery'
import { newsCategory, phoneHref, sections } from '@/lib/content/site'
import { Photo } from '../photos/album-list'
import { Downloads, Pictures } from '../attachments'
import { GuideLinks } from '../parents/guide-links'
import { MediaMenu } from '../photos/media-menu'
import { Pagination } from '../pagination'
import { PageHead } from '../journal'
import { listURL, recordID } from '../query'

type Query = { page?: string; category?: string; venue?: string }
type Props = { params: Promise<{ section: string }>; searchParams: Promise<Query> }
function name(section: string) {
  if (!Object.hasOwn(sections, section)) notFound()
  return sections[section as keyof typeof sections]
}
function filters(section: string, query: Query) {
  return {
    page: section === 'contact' ? 1 : pageNumber(query.page),
    category:
      typeof query.category === 'string' && section === 'news'
        ? query.category.trim().slice(0, 100)
        : undefined,
    venue: section === 'venues' ? recordID(query.venue) : undefined,
  }
}
export async function generateMetadata({ params, searchParams }: Props) {
  const { section } = await params
  const { page, category } = filters(section, await searchParams)
  return {
    title: name(section),
    alternates: { canonical: listURL('/' + section, { page, category }) },
  }
}
async function Contacts() {
  const info = await globalContent('site-settings')
  const contacts = [
    { label: '', phone: info.phone, email: info.email },
    ...(info.contacts ?? []),
  ].filter((c) => c.phone || c.email)
  return (
    <div className="reading contacts">
      {info.address && <p>{info.address}</p>}
      {!info.address && !contacts.length && !info.links?.length && (
        <p>Контакты пока не опубликованы.</p>
      )}
      {contacts.map((c, i) => (
        <div className="contact-block" key={i}>
          {c.label && <h2>{c.label}</h2>}
          {c.phone && <a href={phoneHref(c.phone)}>{c.phone}</a>}{' '}
          {c.email && <a href={'mailto:' + c.email}>{c.email}</a>}
        </div>
      ))}
      {info.links?.map((l) => (
        <p key={l.id}>
          <a href={l.url}>{l.label}</a>
        </p>
      ))}
      <nav className="subnav" aria-label="Полезные ссылки">
        <Link href="/sessions">Наши проекты</Link>
        <Link href="/info">Условия и документы</Link>
      </nav>
    </div>
  )
}
async function GuideIndex({ section, page }: { section: 'about' | 'info'; page: number }) {
  const [guides, home, files] = await Promise.all([
    listGuides(page, section),
    section === 'about' && page === 1 ? globalContent('homepage') : null,
    section === 'info' && page === 1 ? listDocuments() : null,
  ])
  return (
    <>
      <PageHead
        title={sections[section]}
        art={section === 'about' ? 'compass' : 'envelope'}
        back={section === 'info' ? '/about' : undefined}
        backLabel={sections.about}
      />
      {section === 'about' && (
        <nav className="subnav" aria-label="О нас">
          {(['team', 'venues', 'info', 'news'] as const).map((s) => (
            <Link key={s} href={'/' + s}>
              {sections[s]}
            </Link>
          ))}
        </nav>
      )}
      {!!home?.highlights?.length && (
        <div className="home-facts">
          {home.highlights.map((item) => (
            <div key={item.id}>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
            </div>
          ))}
        </div>
      )}
      {home?.about && (
        <details className="reading">
          <summary>Как проходят выездные проекты</summary>
          <p>{home.about}</p>
        </details>
      )}
      {!!guides.docs.length && <GuideLinks guides={guides.docs} />}
      <Pagination result={guides} />
      {files && <Downloads documents={files.docs} />}
      {section === 'info' && (
        <nav className="subnav" aria-label="Другие разделы">
          <Link href="/sessions">Наши проекты</Link>
          <Link href="/contact">Контакты</Link>
        </nav>
      )}
    </>
  )
}
export default async function Index({ params, searchParams }: Props) {
  const { section } = await params
  if (section === 'courses') redirect('/sessions#city')
  const title = name(section)
  const { page, category, venue } = filters(section, await searchParams)
  if (section === 'about' || section === 'info') return <GuideIndex section={section} page={page} />
  const list = section === 'contact' ? null : await communityList(section, page, category, venue)
  const about = ['team', 'venues', 'news'].includes(section)
  const links = await sessionLinks(
    list?.docs.flatMap((d) =>
      'program' in d && d.program && typeof d.program === 'object' ? [d.program.id] : [],
    ) ?? [],
  )
  return (
    <>
      <PageHead
        title={title}
        art="compass"
        back={about ? '/about' : undefined}
        backLabel={sections.about}
      />
      {section === 'contact' && <Contacts />}
      {section === 'videos' && <MediaMenu current="videos" />}
      {category && (
        <p>
          Рубрика «{newsCategory(category)}» · <Link href="/news">Все новости</Link>
        </p>
      )}
      {venue && <Link href="/venues">Все базы отдыха</Link>}
      {list && (
        <>
          {!list.docs.length && (
            <p>
              {page > 1
                ? 'На этой странице больше нет материалов.'
                : category
                  ? 'В этой рубрике пока нет новостей.'
                  : venue
                    ? 'Описание этой базы пока недоступно.'
                    : 'Материалы пока не опубликованы.'}
            </p>
          )}
          <div className={'directory directory-' + section}>
            {list.docs.map((d) => (
              <article
                className="reading"
                key={d.id}
                id={
                  section === 'venues'
                    ? 'venue-' + d.id
                    : section === 'reviews'
                      ? 'review-' + d.id
                      : undefined
                }
              >
                {'portrait' in d &&
                  (d.slug && d.portrait && typeof d.portrait === 'object' && d.portrait.url ? (
                    <Link href={'/team/' + d.slug} aria-label={d.name} tabIndex={-1}>
                      <Photo file={d.portrait} size="card" />
                    </Link>
                  ) : (
                    <Photo file={d.portrait} size="card" />
                  ))}
                {'cover' in d && <Photo file={d.cover} size="card" expandable />}
                {'publishedAt' in d && (
                  <small>
                    <time dateTime={d.publishedAt}>
                      {new Date(d.publishedAt).toLocaleDateString('ru-RU', {
                        timeZone: 'Europe/Moscow',
                      })}
                    </time>{' '}
                    {d.category && (
                      <Link href={'/news?category=' + encodeURIComponent(d.category)}>
                        {newsCategory(d.category)}
                      </Link>
                    )}
                  </small>
                )}
                <h2>
                  {'slug' in d && d.slug ? (
                    <Link href={'/' + section + '/' + d.slug}>
                      {'name' in d ? d.name : d.title}
                    </Link>
                  ) : 'name' in d ? (
                    d.name
                  ) : (
                    d.title
                  )}
                </h2>
                {'locality' in d && (
                  <>
                    <p>{d.locality}</p>
                    <VenueContent venue={d} />
                  </>
                )}
                {'name' in d && d.bio && (
                  <p>{d.slug ? d.bio.split(/\n{2,}/).find((line) => line.length > 45) : d.bio}</p>
                )}
                {'approved' in d && (
                  <>
                    <p>{d.body}</p>
                    <Pictures files={d.images} />
                    {(d.year || d.signature) && (
                      <small>{[d.year, d.signature].filter(Boolean).join(' · ')}</small>
                    )}
                  </>
                )}
                {'clip' in d && d.clip && typeof d.clip === 'object' && d.clip.url && (
                  <video
                    className="archive-video"
                    controls
                    preload="none"
                    playsInline
                    aria-label={d.title}
                    src={d.clip.url}
                  />
                )}
                {'url' in d && section === 'videos' && d.url && (
                  <a href={d.url}>Смотреть видео у источника</a>
                )}
                {'program' in d && d.program && typeof d.program === 'object' && (
                  <p>
                    <Link href={links.get(d.program.id) ?? '/sessions'}>{d.program.title}</Link>
                  </p>
                )}
              </article>
            ))}
          </div>
          <Pagination result={list} query={listURL('', { category, venue })} />
        </>
      )}
    </>
  )
}
