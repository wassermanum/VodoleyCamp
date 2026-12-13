import Link from 'next/link'
import { catalogPage, pageNumber } from '@/lib/content/catalog'
import { seasons } from '@/lib/content/calendar'
import { PageHead } from '../journal'
import { ProgramImage, SessionList } from '../lists'
import { Pagination } from '../pagination'
import { ageValue, listURL, yearValue } from '../query'
export const dynamic = 'force-dynamic'
type Query = { year?: string; season?: string; age?: string; page?: string }
type Props = { searchParams: Promise<Query> }
function filters(query: Query) {
  const season =
    typeof query.season === 'string' && Object.hasOwn(seasons, query.season)
      ? query.season
      : undefined
  return {
    season,
    year: yearValue(query.year),
    age: ageValue(query.age),
    page: pageNumber(query.page),
  }
}
export async function generateMetadata({ searchParams }: Props) {
  return {
    title: 'Программы и даты смен',
    alternates: { canonical: listURL('/programs', filters(await searchParams)) },
  }
}
export default async function Programs({ searchParams }: Props) {
  const { season, age, year, page } = filters(await searchParams)
  const now = new Date()
  const { result, groups } = await catalogPage(now, page, { season, age, year })
  const query = listURL('', { season, year, age })
  const filtered = Boolean(query)
  return (
    <>
      <PageHead
        title="Программы смен"
        intro="Подберите смену по возрасту и сезону. Чтобы посмотреть прошедшие заезды, укажите год."
        art="compass"
      />
      <form
        key={query}
        className="filter"
        id="filter"
        action="/programs#filter"
        aria-label="Подбор смены"
      >
        <label>
          Сезон{' '}
          <select name="season" defaultValue={season}>
            <option value="">Любой</option>
            {Object.entries(seasons).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Возраст в годах <input type="number" min="0" max="99" name="age" defaultValue={age} />
        </label>
        <label>
          Год начала
          <input
            min="1000"
            max="9999"
            type="number"
            placeholder="ГГГГ"
            name="year"
            defaultValue={year}
          />
        </label>
        <button>Показать программы</button>
        {filtered && <Link href="/programs#filter">Сбросить фильтры</Link>}
      </form>
      {season && year && result.docs.length > 0 && (
        <p>
          <Link href={listURL('/seasons/' + year + '/' + season, { age })}>
            Все заезды сезона по датам
          </Link>
        </p>
      )}
      {result.docs.length ? (
        <>
          {result.docs.map((p, index) => {
            const rows = (groups.get(p.id) ?? []).slice(0, 6)
            return (
              <article className="catalog-entry" key={p.id}>
                <Link
                  className="card-art"
                  href={'/programs/' + p.slug}
                  aria-label={p.title}
                  tabIndex={-1}
                >
                  <ProgramImage program={p} priority={index === 0} />
                </Link>
                <div>
                  <h2>
                    <Link href={'/programs/' + p.slug}>{p.title}</Link>
                  </h2>
                  {p.summary && !rows.some((row) => row.edition === p.summary) && (
                    <p>{p.summary}</p>
                  )}
                  {rows.length ? (
                    <SessionList rows={rows} now={now} />
                  ) : (
                    <p>Новые даты пока не объявлены.</p>
                  )}
                  <Link href={'/programs/' + p.slug + '#dates'}>Все даты и архив</Link>
                </div>
              </article>
            )
          })}
        </>
      ) : (
        <div className="empty">
          <p>
            {page > 1
              ? 'На этой странице больше нет программ.'
              : filtered
                ? 'Программ по этому запросу пока нет.'
                : 'Список программ пока готовится.'}
          </p>
          {page > 1 && (
            <Link href={listURL('/programs', { season, age, year })}>К началу списка</Link>
          )}
          {filtered && page === 1 && <Link href="/programs#filter">Показать все программы</Link>}
          <Link href="/contact">Уточнить даты в лагере</Link>
        </div>
      )}
      <Pagination result={result} query={query} />
    </>
  )
}
