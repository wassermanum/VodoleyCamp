import Link from 'next/link'
import { sessionCatalog, sessionDetails } from '@/lib/content/catalog'
import { seasons } from '@/lib/content/calendar'
import { PageHead } from '../journal'
import { SessionCards } from '../lists'
import { Pagination } from '../pagination'
import { listURL } from '../query'
import { sessionFilters, type CatalogProps } from './filters'
import './catalog.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: CatalogProps) {
  return {
    title: 'Заезды в лагерь',
    alternates: { canonical: listURL('/sessions', sessionFilters(await searchParams)) },
  }
}

export default async function Sessions({ searchParams }: CatalogProps) {
  const { season, age, year, page } = sessionFilters(await searchParams)
  const now = new Date()
  const result = await sessionCatalog(now, page, { season, age, year })
  const query = listURL('', { season, year, age })
  const current: typeof result.docs = []
  const past = new Map<string, typeof result.docs>()
  for (const row of result.docs) {
    if (!sessionDetails(row, now).past) {
      current.push(row)
      continue
    }
    const startYear = row.startDay.slice(0, 4)
    if (!past.has(startYear)) past.set(startYear, [])
    past.get(startYear)!.push(row)
  }
  return (
    <div className="session-catalog">
      <PageHead
        title="Заезды в лагерь"
        intro="Чтобы увидеть все заезды из архива, укажите год."
        art="compass"
      />
      <form
        key={query}
        className="filter"
        id="filter"
        action="/sessions#filter"
        aria-label="Подбор заезда"
      >
        <label>
          Сезон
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
          Возраст в годах
          <input type="number" min="0" max="99" name="age" defaultValue={age} />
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
        <button>Показать заезды</button>
        {query && <Link href="/sessions#filter">Сбросить фильтры</Link>}
      </form>
      {current.length > 0 && (
        <section>
          <h2>Ближайшие заезды</h2>
          <SessionCards rows={current} now={now} catalog priority />
        </section>
      )}
      {[...past].map(([startYear, rows], index) => (
        <section className="past-sessions" key={startYear}>
          <h2>
            Прошедшие заезды <span>{startYear}</span>
          </h2>
          <SessionCards rows={rows} now={now} catalog priority={!current.length && index === 0} />
        </section>
      ))}
      {!result.docs.length && (
        <div className="empty">
          <p>
            {page > 1
              ? 'На этой странице больше нет заездов.'
              : query
                ? 'Заездов по этим условиям пока нет.'
                : 'Даты заездов пока не объявлены.'}
          </p>
          {page > 1 && <Link href={'/sessions' + query}>К началу списка</Link>}
          <Link href="/contact">Уточнить даты в лагере</Link>
        </div>
      )}
      <Pagination result={result} query={query} />
    </div>
  )
}
