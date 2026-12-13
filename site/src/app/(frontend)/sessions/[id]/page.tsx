import { SessionDetails } from '../details'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/content/catalog'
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
        title: (data.edition || data.program.title) + ' · ' + data.startDay,
        description: data.program.summary,
        alternates: { canonical: '/sessions/' + id },
      }
    : {}
}
