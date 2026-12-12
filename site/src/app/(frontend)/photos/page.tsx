import { Pagination } from '../pagination'
export const metadata = { title: 'Фотодневник' }
import Link from 'next/link'
import { PageHead } from '../journal'
import { pageNumber } from '@/lib/content/catalog'
import { listAlbums } from '@/lib/content/photos'
import { AlbumList } from './album-list'
export const dynamic = 'force-dynamic'
export default async function Gallery({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; program?: string }>
}) {
  const query = await searchParams
  const program = query.program
  const result = await listAlbums(
    program ? { 'program.slug': { equals: program } } : {},
    pageNumber(query.page),
  )
  const parameters = new URLSearchParams(program ? { program } : {})
  if (result.nextPage) parameters.set('page', String(result.nextPage))
  return (
    <>
      <PageHead title="Фотодневник" intro="Альбомы смен по годам." art="twig" />
      <Link href="/videos">Видео лагеря</Link>
      {result.docs.length ? (
        <AlbumList albums={result.docs} />
      ) : (
        <p>Опубликованных альбомов пока нет.</p>
      )}
      <Pagination result={result} query={parameters.toString()} />
    </>
  )
}
