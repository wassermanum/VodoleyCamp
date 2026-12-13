import { notFound } from 'next/navigation'
import { getGuide } from '@/lib/content/editorial'
import { Guide } from '../guide'
export const dynamic = 'force-dynamic'
export default async function ParentPage({ params }: { params: Promise<{ slug: string }> }) {
  const guide = await getGuide((await params).slug)
  if (!guide) notFound()
  return <Guide guide={guide} />
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await getGuide(slug)
  return data && { title: data.title, alternates: { canonical: '/parents/' + slug } }
}
