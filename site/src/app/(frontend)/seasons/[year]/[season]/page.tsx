import { notFound } from 'next/navigation'
import { seasons } from '@/lib/content/calendar'
import { scheduleRows } from '@/lib/content/catalog'
import { PageHead } from '../../../journal'
import { SessionList } from '../../../lists'
import Link from 'next/link'
import { ageValue, listURL } from '../../../query'
type Props = {
  params: Promise<{ season: string; year: string }>
  searchParams: Promise<{ age?: string }>
}
async function selection(props: Props) {
  const { year, season } = await props.params
  if (!/^[1-9]\d{3}$/.test(year) || !Object.hasOwn(seasons, season)) notFound()
  return {
    year: Number(year),
    season,
    title: seasons[season as keyof typeof seasons] + ' ' + year,
    path: '/seasons/' + year + '/' + season,
  }
}
export async function generateMetadata(props: Props) {
  const { title, path } = await selection(props)
  return { title, alternates: { canonical: path } }
}
export default async function Season(props: Props) {
  const { year, season, title, path } = await selection(props)
  const age = ageValue((await props.searchParams).age)
  const now = new Date()
  const rows = await scheduleRows(now, { year, season }, true)
  if (!rows.length) notFound()
  const visible =
    age === undefined
      ? rows
      : rows.filter(
          (s) => s.minAge != null && s.maxAge != null && s.minAge <= age && age <= s.maxAge,
        )
  return (
    <>
      <PageHead title={title} art="compass" back="/sessions" backLabel="Наши проекты" />
      <form
        key={age ?? 'any'}
        className="filter"
        id="filter"
        action={path + '#filter'}
        aria-label="Подбор по возрасту"
      >
        <label>
          Возраст в годах <input type="number" min="0" max="99" name="age" defaultValue={age} />
        </label>
        <button>Подобрать проекты</button>
        {age !== undefined && <Link href={path + '#filter'}>Весь сезон</Link>}
      </form>
      {visible.length ? (
        <SessionList rows={visible} now={now} />
      ) : (
        <p>В этом сезоне нет проектов для указанного возраста.</p>
      )}
      <nav className="subnav" aria-label="Другие варианты">
        <Link href={listURL('/sessions', { year, age })}>Проекты на {year} год</Link>
        <Link href={listURL('/sessions', { age })}>Подобрать другой сезон</Link>
      </nav>
    </>
  )
}
