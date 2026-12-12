import { SessionDetails } from '../details'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/content/catalog'
export const dynamic = 'force-dynamic'
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) notFound()
  const s = await getSession(Number(id))
  if (!s || typeof s.program !== 'object') notFound()
  return <SessionDetails session={s} />
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return {}
  const data = await getSession(Number(id))
  return data && typeof data.program === 'object' && data.program
    ? { title: (data.edition || data.program.title) + ' · ' + data.startDay }
    : {}
}
