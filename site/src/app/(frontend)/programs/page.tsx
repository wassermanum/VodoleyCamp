import Link from 'next/link'
import { catalogPage, pageNumber } from '@/lib/content/catalog'
import { seasons } from '@/lib/content/calendar'
import { PageHead } from '../journal'
import { ProgramImage, SessionList } from '../lists'
export const dynamic = 'force-dynamic'
import { Pagination } from '../pagination'
export const metadata = { title: 'Программы и даты смен' }
type Query = { year?: string; season?: string; age?: string; page?: string }
export default async function Programs({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const season = Object.hasOwn(seasons, query.season ?? '') ? query.season : undefined
  const age =
    typeof query.age === 'string' && /^\d{1,2}$/.test(query.age) ? Number(query.age) : undefined
  const year =
    typeof query.year === 'string' && /^[1-9]\d{3}$/.test(query.year)
      ? Number(query.year)
      : undefined
  const now = new Date()
  const { result, groups } = await catalogPage(now, pageNumber(query.page), { season, age, year })
  const next = new URLSearchParams()
  if (year) next.set('year', String(year))
  if (season) next.set('season', season)
  if (age !== undefined) next.set('age', String(age))
  if (result.nextPage) next.set('page', String(result.nextPage))
  return (
    <>
      <PageHead
        title="Программы смен"
        intro="Выберите тему, а затем посмотрите даты, возраст участников и условия конкретного заезда."
        art="compass"
      />
      <form className="filter" id="filter">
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
            placeholder="Ближайшие"
            name="year"
            defaultValue={year}
          />
        </label>
        <button>Показать программы</button>
      </form>
      {result.docs.length ? (
        <>
          {result.docs.map((p) => {
            const rows = groups.get(p.id) ?? []
            return (
              <div className="catalog-entry" key={p.id}>
                <Link className="card-art" href={'/programs/' + p.slug} aria-label={p.title}>
                  <ProgramImage program={p} />
                </Link>
                <div>
                  <h2>
                    <Link href={'/programs/' + p.slug}>{p.title}</Link>
                  </h2>
                  <p>{p.summary}</p>
                  {rows.length ? (
                    <SessionList rows={rows.slice(0, 6)} now={now} />
                  ) : (
                    <p>Новые даты пока не объявлены.</p>
                  )}
                  <Link href={'/programs/' + p.slug + '#dates'}>Все даты и архив</Link>
                </div>
              </div>
            )
          })}
        </>
      ) : (
        <p>Программ по этому запросу пока нет.</p>
      )}
      <Pagination result={result} query={next.toString()} />
    </>
  )
}
