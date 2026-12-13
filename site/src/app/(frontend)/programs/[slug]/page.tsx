import { ProgramOverview } from '../overview'
import { notFound } from 'next/navigation'
import { getProgram, pageNumber } from '@/lib/content/catalog'
import { listURL } from '../../query'
export const dynamic = 'force-dynamic'
export default async function ProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string; archive?: string }>
}) {
  const program = await getProgram((await params).slug)
  if (!program) notFound()
  const query = await searchParams
  return <ProgramOverview program={program} query={query} />
}
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string; archive?: string }>
}) {
  const { slug } = await params
  const data = await getProgram(slug)
  const query = await searchParams
  return (
    data && {
      title: data.title,
      description: data.summary,
      alternates: {
        canonical: listURL('/programs/' + slug, {
          page: pageNumber(query.page),
          archive: pageNumber(query.archive),
        }),
      },
    }
  )
}
