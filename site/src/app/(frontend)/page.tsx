import { homeUpdates } from '@/lib/content/community'
import Link from 'next/link'
import { globalContent } from '@/lib/content/editorial'
import { Photo } from './photos/album-list'
import { UpcomingProjects } from './lists'
import { Postcard } from './postcard'
import { viewerFrame } from '@/lib/content/viewer'
import { PhotoButton, PhotoGroup } from './photos/viewer'
import { Art, ArrowLink, SectionHead } from './journal'
export const dynamic = 'force-dynamic'
export const metadata = { alternates: { canonical: '/' } }
function excerpt(body: string, title: string) {
  const text = body.trim().replace(/\s+/g, ' ')
  if (text === title.trim()) return null
  return text.length <= 170 ? text : text.slice(0, 170).replace(/\s+\S*$/, '') + '…'
}

export default async function Home() {
  const now = new Date()
  const [home, { news, reviews }] = await Promise.all([globalContent('homepage'), homeUpdates()])
  const title = home.title || 'Каникулы с историей'
  const words = title.trim().split(/\s+/)
  const accent = words.length === 2 ? words.pop() : null
  const frames = [home.cover, ...(home.images || [])]
    .flatMap((file) => (file && typeof file === 'object' && file.url ? [file] : []))
    .filter((file, i, all) => all.findIndex((f) => f.id === file.id) === i)
    .slice(0, 6)
  return (
    <>
      <section className="opening">
        <div className="opening-copy">
          <p className="eyebrow">
            <svg
              width="37"
              height="24"
              viewBox="0 0 37 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3 21h31M9 21a9.5 9.5 0 0 1 19 0" />
              <path d="M18 2v5M7 6l3.5 4M29 5l-3 5M1.5 14l4.5 1M35 13l-4 2" stroke="var(--sun)" />
            </svg>
            Лагерь «Водолей»
          </p>
          <h1>
            {words.join(' ')}
            {accent && (
              <>
                {' '}
                <em>{accent}</em>
              </>
            )}
          </h1>
          <p className="lead">
            {home.intro?.replace(/от (\d+) до (\d+) лет/g, 'от\u00a0$1 до\u00a0$2\u00a0лет') ||
              'Игры, мастерские и долгие вечера у костра. Здесь каждая смена становится отдельной историей.'}
          </p>
          <ArrowLink button href="#upcoming">
            Ближайшие проекты
          </ArrowLink>
        </div>
        <PhotoGroup frames={frames.map((file) => viewerFrame(file))}>
          <Postcard
            slides={frames.map((file, index) => ({
              label: file.alt?.split(' · фото')[0] || 'Из лагерного дневника',
              image: (
                <PhotoButton index={index} label={file.alt}>
                  <Photo file={file} size="large" priority={index === 0} />
                </PhotoButton>
              ),
              wide: Boolean(file.width && file.height && file.width / file.height > 2.25),
            }))}
            fallback={
              frames.length ? null : (
                <Art
                  name="lake"
                  priority
                  alt="Рисованная открытка с палатками и лодкой у лесного озера"
                />
              )
            }
          />
        </PhotoGroup>
      </section>
      <section className="journal-section" id="upcoming">
        <SectionHead title="Ближайшие проекты" href="/sessions" action="Все проекты" />
        <UpcomingProjects now={now} />
      </section>
      {news.length > 0 && (
        <section className="journal-section">
          <SectionHead title="Наши новости" href="/news" action="Все новости" />
          <ul className="news-list">
            {news.map((n) => (
              <li key={n.id}>
                <time dateTime={n.publishedAt}>
                  {new Date(n.publishedAt).toLocaleDateString('ru-RU', {
                    timeZone: 'Europe/Moscow',
                  })}
                </time>
                <Link href={'/news/' + n.slug}>{n.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {reviews.length > 0 && (
        <section className="journal-section">
          <SectionHead title="Отзывы о наших проектах" href="/reviews" action="Все отзывы" />
          <ul className="home-reviews">
            {reviews.map((review) => {
              const preview = excerpt(review.body, review.title)
              const byline = [review.signature, review.year].filter(Boolean).join(' · ')
              return (
                <li key={review.id}>
                  <h3>
                    <Link href={'/reviews#review-' + review.id}>{review.title}</Link>
                  </h3>
                  {preview && <blockquote>{preview}</blockquote>}
                  {byline && <small>{byline}</small>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
