import { SessionDetails } from '../details'
import { notFound } from 'next/navigation'
import { getSession, sessionTitle } from '@/lib/content/catalog'
import { projectPeriod } from '@/lib/content/calendar'
import { recordID } from '../../query'
export const dynamic = 'force-dynamic'
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = recordID((await params).id)
  if (!id) notFound()
  const s = await getSession(id)
  if (!s?.program || typeof s.program !== 'object') notFound()
  return <SessionDetails session={s} />
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = recordID((await params).id)
  if (!id) return {}
  const data = await getSession(id)
  return data && typeof data.program === 'object' && data.program
    ? {
        title: sessionTitle(data) + ' · ' + projectPeriod(data),
        description: data.program.summary,
        alternates: { canonical: '/sessions/' + id },
      }
    : {}
}
