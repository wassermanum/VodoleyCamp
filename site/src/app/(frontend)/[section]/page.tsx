import Link from 'next/link'
import { notFound } from 'next/navigation'
import { communityList } from '@/lib/content/community'
import { listGuides, globalContent } from '@/lib/content/editorial'
import { pageNumber } from '@/lib/content/catalog'
import { phoneHref, sections } from '@/lib/content/site'
import { Photo } from '../photos/album-list'
import { Pagination } from '../pagination'
import { PageHead } from '../journal'

type Params = { params: Promise<{ section: string }> }
function name(section: string) {
  if (!Object.hasOwn(sections, section)) notFound()
  return sections[section as keyof typeof sections]
}
export async function generateMetadata({ params }: Params) {
  return { title: name((await params).section) }
}
async function Contacts() {
  const info = await globalContent('site-settings')
  return (
    <div className="reading">
      {info.address && <p>{info.address}</p>}
      {!info.phone && !info.email && !info.contacts?.length && !info.links?.length && (
        <p>Контакты пока не опубликованы.</p>
      )}
      {[{ label: '', phone: info.phone, email: info.email }, ...(info.contacts ?? [])].map(
        (c, i) => (
          <div key={i}>
            {c.label && <h2>{c.label}</h2>}
            {c.phone && <a href={phoneHref(c.phone)}>{c.phone}</a>}{' '}
            {c.email && <a href={'mailto:' + c.email}>{c.email}</a>}
          </div>
        ),
      )}
      {info.links?.map((l) => (
        <p key={l.id}>
          <a href={l.url}>{l.label}</a>
        </p>
      ))}
    </div>
  )
}
export default async function Index({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ page?: string; category?: string }> }) {
  const { section } = await params
  const title = name(section)
  const query = await searchParams
  const page = pageNumber(query.page)
  const category =
    typeof query.category === 'string' && section === 'news'
      ? query.category.slice(0, 100)
      : undefined
  const list =
    section === 'about' || section === 'info'
      ? await listGuides(page, section)
      : await communityList(section, page, category)
  return (
    <>
      <PageHead title={title} art="compass" />
      {section === 'contact' && <Contacts />}
      {section === 'about' && (
        <nav className="subnav" aria-label="О лагере">
          {(['team', 'venues', 'news', 'reviews', 'videos', 'info'] as const).map((s) => (
            <Link key={s} href={'/' + s}>
              {sections[s]}
            </Link>
          ))}
        </nav>
      )}
      {category && <Link href="/news">Все новости</Link>}
      {list && (
        <>
          {!list.docs.length && <p>Материалы пока не опубликованы.</p>}
          {list.docs.map((d) => (
            <article className="reading" key={d.id}>
              {'portrait' in d && <Photo file={d.portrait} size="thumbnail" />}
              {'cover' in d && <Photo file={d.cover} size="card" />}
              {'publishedAt' in d && (
                <small>
                  {new Date(d.publishedAt).toLocaleDateString('ru-RU', {
                    timeZone: 'Europe/Moscow',
                  })}{' '}
                  {d.category && (
                    <Link href={'/news?category=' + encodeURIComponent(d.category)}>
                      {d.category}
                    </Link>
                  )}
                </small>
              )}
              <h2>
                {'slug' in d && d.slug ? (
                  <Link href={'/' + section + '/' + d.slug}>{'name' in d ? d.name : d.title}</Link>
                ) : 'name' in d ? (
                  d.name
                ) : (
                  d.title
                )}
              </h2>
              {'locality' in d && <p>{[d.locality, d.description].filter(Boolean).join(' · ')}</p>}
              {'name' in d && <p>{d.bio}</p>}
              {'approved' in d && (
                <>
                  <p>{d.body}</p>
                  <small>{[d.year, d.signature].filter(Boolean).join(' · ')}</small>
                </>
              )}
              {'period' in d && (
                <p>
                  {d.period} · {d.fee}
                </p>
              )}
              {'url' in d && section === 'videos' && d.url && <a href={d.url}>Смотреть видео</a>}
            </article>
          ))}
          <Pagination
            result={list}
            query={category ? 'category=' + encodeURIComponent(category) : ''}
          />
        </>
      )}
    </>
  )
}
