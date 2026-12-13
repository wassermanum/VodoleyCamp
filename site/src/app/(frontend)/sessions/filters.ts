import { seasons } from '@/lib/content/calendar'
import { pageNumber } from '@/lib/content/catalog'
import { ageValue, yearValue } from '../query'

type Query = { year?: string; season?: string; age?: string; page?: string }
export type CatalogProps = { searchParams: Promise<Query> }

export function sessionFilters(query: Query) {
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
