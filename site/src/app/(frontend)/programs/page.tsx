import Link from 'next/link'
import { listPrograms, matchingPrograms, pageNumber, sessions } from '@/lib/content/catalog'
import { seasons } from '@/lib/content/calendar'
import { SessionList } from '../lists'
export const dynamic = 'force-dynamic'
type Query = { season?: string; age?: string; page?: string }
export default async function Programs({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const season = Object.hasOwn(seasons, query.season ?? '') ? query.season : undefined
  const age =
    typeof query.age === 'string' && /^\d{1,2}$/.test(query.age) ? Number(query.age) : undefined
  const ids = await matchingPrograms(season, age)
  const result = await listPrograms(pageNumber(query.page), ids)
  const now = new Date()
  const next = new URLSearchParams()
  if (season) next.set('season', season)
  if (age !== undefined) next.set('age', String(age))
  if (result.nextPage) next.set('page', String(result.nextPage))
  return (
    <>
      <h1>Программы</h1>
      <form>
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
        <button>Показать программы</button>
      </form>
      {result.docs.length ? (
        <>
          {await Promise.all(
            result.docs.map(async (p) => {
              const rows = await sessions({
                and: [
                  { program: { equals: p.id } },
                  ...(season ? [{ season: { equals: season } }] : []),
                  ...(age !== undefined
                    ? [
                        { minAge: { less_than_equal: age } },
                        { maxAge: { greater_than_equal: age } },
                      ]
                    : []),
                ],
              })
              return (
                <section key={p.id}>
                  <h2>
                    <Link href={'/programs/' + p.slug}>{p.title}</Link>
                  </h2>
                  <p>{p.summary}</p>
                  {rows.docs.length > 0 && <SessionList rows={rows.docs} now={now} />}
                </section>
              )
            }),
          )}
        </>
      ) : (
        <p>Программ по этому запросу пока нет.</p>
      )}
      {result.nextPage && <Link href={'/programs?' + next}>Следующая страница</Link>}
    </>
  )
}
