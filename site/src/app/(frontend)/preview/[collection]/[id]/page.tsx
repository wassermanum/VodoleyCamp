import { getPayload } from 'payload'
import config from '@payload-config'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { ProgramOverview } from '../../../programs/overview'
import { SessionDetails } from '../../../sessions/details'
import { Guide } from '../../../parents/guide'
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default async function Preview({
  params,
}: {
  params: Promise<{ collection: string; id: string }>
}) {
  const { collection, id } = await params
  if (
    !['programs', 'sessions', 'pages'].includes(collection) ||
    !/^[1-9]\d{0,9}$/.test(id) ||
    Number(id) > 2147483647
  )
    notFound()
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
      return <ProgramOverview program={program} />
    }
    if (collection === 'sessions') {
      const {
        docs: [session],
      } = await payload.find({ collection: 'sessions', ...read })
      if (!session) notFound()
      if (!session.startDay || !session.endDay || !session.timeZone || !session.program)
        return <p>Заполните программу, даты и часовой пояс, чтобы посмотреть заезд.</p>
      return <SessionDetails session={session} />
    }
    const {
      docs: [guide],
    } = await payload.find({ collection: 'pages', ...read })
    if (!guide) notFound()
    return <Guide guide={guide} />
  }
  return (
    <>
      <p>Предпросмотр для редактора</p>
      <Link href={'/admin/collections/' + collection + '/' + id}>Вернуться к редактированию</Link>
      {await content()}
    </>
  )
}
