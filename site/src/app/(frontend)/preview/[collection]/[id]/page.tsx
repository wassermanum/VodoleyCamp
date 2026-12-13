import { getPayload } from 'payload'
import config from '@payload-config'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isCalendarDay } from '@/lib/content/calendar'
import { recordID } from '../../../query'
import type { Page, Program, Session } from '@/payload-types'
import { ProgramDetails } from '../../../programs/details'
import { SessionDetails } from '../../../sessions/details'
import { Guide } from '../../../parents/guide'
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
function Related({ doc }: { doc: Page | Program | Session }) {
  const pending = new Set<string>()
  if ('documents' in doc) {
    for (const file of doc.documents ?? []) {
      if (file && typeof file === 'object' && !file.approved) pending.add(file.title)
    }
  }
  if ('program' in doc) {
    if (doc.program && typeof doc.program === 'object' && doc.program._status !== 'published')
      pending.add(doc.program.title)
    for (const page of doc.guides ?? []) {
      if (page && typeof page === 'object' && page._status !== 'published') pending.add(page.title)
    }
    for (const { person } of doc.team ?? []) {
      if (person && typeof person === 'object' && person._status !== 'published')
        pending.add(person.name)
    }
  }
  const program = 'summary' in doc ? doc : 'program' in doc ? doc.program : null
  if (program && typeof program === 'object') {
    const venue = 'venue' in doc && typeof doc.venue === 'object' ? doc.venue : null
    for (const file of [
      program.cover,
      ...(program.images ?? []),
      ...(program.gallery ?? []),
      venue?.cover,
      ...(venue?.gallery ?? []),
      ...(program.activities ?? []).map((a) => a.image),
    ]) {
      if (file && typeof file === 'object' && !file.approved) pending.add(file.alt)
    }
  }
  if (!pending.size) return null
  return (
    <details className="preview-notice">
      <summary>Связанные черновики и файлы без допуска ({pending.size})</summary>
      <ul>
        {[...pending].map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </details>
  )
}

function validTimeZone(timeZone: string) {
  if (!timeZone) return false
  try {
    new Intl.DateTimeFormat('ru', { timeZone })
    return true
  } catch {
    return false
  }
}
export default async function Preview({
  params,
}: {
  params: Promise<{ collection: string; id: string }>
}) {
  const { collection, id } = await params
  if (!['programs', 'sessions', 'pages'].includes(collection) || !recordID(id)) notFound()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()
  const read = {
    user,
    draft: true,
    overrideAccess: false,
    depth: 2,
    where: { id: { equals: Number(id) } },
    limit: 1,
  } as const
  async function content() {
    if (collection === 'programs') {
      const {
        docs: [program],
      } = await payload.find({ collection: 'programs', ...read })
      if (!program) notFound()
      return (
        <>
          <Related doc={program} />
          <ProgramDetails program={program} />
        </>
      )
    }
    if (collection === 'sessions') {
      const {
        docs: [session],
      } = await payload.find({ collection: 'sessions', ...read })
      if (!session) notFound()
      if (
        !isCalendarDay(session.startDay) ||
        !isCalendarDay(session.endDay) ||
        !validTimeZone(session.timeZone) ||
        !session.program
      )
        return <p>Заполните программу, даты и часовой пояс, чтобы посмотреть заезд.</p>
      return (
        <>
          <Related doc={session} />
          <SessionDetails session={session} />
        </>
      )
    }
    const {
      docs: [guide],
    } = await payload.find({ collection: 'pages', ...read })
    if (!guide) notFound()
    return (
      <>
        <Related doc={guide} />
        <Guide guide={guide} />
      </>
    )
  }
  return (
    <>
      <aside className="preview-notice">
        <strong>Предпросмотр для редактора</strong>
        <p>
          Здесь видны сохранённые черновики. Проверьте связанные материалы перед публикацией заезда.
        </p>
        <Link href={'/admin/collections/' + collection + '/' + id}>Вернуться к редактированию</Link>
      </aside>
      {await content()}
    </>
  )
}
