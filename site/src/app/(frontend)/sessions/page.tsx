import Link from 'next/link'
import { cityProjects, sessionCatalog } from '@/lib/content/catalog'
import { seasons } from '@/lib/content/calendar'
import { PageHead } from '../journal'
import { ProjectCards } from '../lists'
import { Pagination } from '../pagination'
import { listURL } from '../query'
import { sessionFilters, type CatalogProps } from './filters'
import './catalog.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: CatalogProps) {
  return {
    title: 'Наши проекты',
    alternates: { canonical: listURL('/sessions', sessionFilters(await searchParams)) },
  }
}

export default async function Sessions({ searchParams }: CatalogProps) {
  const { season, age, year, page } = sessionFilters(await searchParams)
  const now = new Date()
  const [city, result] = await Promise.all([
    cityProjects(now),
    sessionCatalog(now, page, { season, age, year, dayCamp: false }, 'projects'),
  ])
  const query = listURL('', { season, year, age })
  const hasCity = Boolean(city.rows.length || city.courses.length)
  return (
    <div className="session-catalog">
      <PageHead title="Наши проекты" art="compass" />
      <nav className="subnav project-nav" aria-label="Виды проектов">
        <Link href="#city">Городские проекты</Link>
        <Link href="#trips">Выездные проекты</Link>
      </nav>
      <section id="city">
        <h2>Городские проекты</h2>
        {hasCity ? (
          <ProjectCards now={now} rows={city.rows} courses={city.courses} catalog priority />
        ) : (
          <p>
            Готовим новые городские проекты. <Link href="/contact">Уточнить расписание</Link>
          </p>
        )}
      </section>
      <section id="trips">
        <h2>Выездные проекты</h2>
        <form
          key={query}
          className="filter"
          id="filter"
          action="/sessions#filter"
          aria-label="Подбор выездного проекта"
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
          {year && (
            <label>
              Год начала
              <input min="1000" max="9999" type="number" name="year" defaultValue={year} />
            </label>
          )}
          <button>Показать проекты</button>
          {query && <Link href="/sessions#filter">Сбросить фильтры</Link>}
        </form>
        {result.docs.length ? (
          <ProjectCards rows={result.docs} now={now} catalog priority={!hasCity} />
        ) : (
          <div className="empty">
            <p>
              {page > 1
                ? 'На этой странице больше нет проектов.'
                : query
                  ? 'По этим условиям пока нет выездных проектов.'
                  : 'Даты выездов пока не объявлены.'}
            </p>
            {page > 1 && <Link href={'/sessions' + query + '#trips'}>К началу списка</Link>}
            <Link href="/contact">Уточнить даты</Link>
          </div>
        )}
        <Pagination result={result} query={query} anchor="trips" />
      </section>
    </div>
  )
}
