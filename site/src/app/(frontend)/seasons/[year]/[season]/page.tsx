import { notFound } from 'next/navigation'
import { seasons } from '@/lib/content/calendar'
import { scheduleRows } from '@/lib/content/catalog'
import { PageHead } from '../../../journal'
import { SessionList } from '../../../lists'
import Link from 'next/link'
type Props = { params: Promise<{ season: string; year: string }> }
async function selection(props: Props) {
  const { year, season } = await props.params
  if (!/^[1-9]\d{3}$/.test(year) || !Object.hasOwn(seasons, season)) notFound()
  return { year: Number(year), season, title: seasons[season as keyof typeof seasons] + ' ' + year }
}
export async function generateMetadata(props: Props) {
  return { title: (await selection(props)).title }
}
export default async function Season(props: Props) {
  const { year, season, title } = await selection(props)
  const now = new Date()
  const rows = await scheduleRows(now, { year, season }, true)
  if (!rows.length) notFound()
  return (
    <>
      <PageHead title={title} art="compass" />
      <SessionList rows={rows} now={now} />
      <Link href={'/programs?season=' + season + '&year=' + year}>Подобрать по возрасту</Link>
    </>
  )
}
