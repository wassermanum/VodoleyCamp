import { theme } from '@/themes/programs'
import { legacyAlbumLink } from '@/lib/content/site'
import Link from 'next/link'
import { PageHead } from '../../journal'
import { notFound } from 'next/navigation'
import { pageNumber, sessionLinks } from '@/lib/content/catalog'
import { albumItems, albumPageSize, getAlbum } from '@/lib/content/photos'
import { reader } from '@/lib/content/reader'
import { Gallery } from '../gallery'
import { listURL } from '../../query'
export const dynamic = 'force-dynamic'

function albumHeading({ title, year }: { title: string; year: number }) {
  return title.includes(String(year)) ? title : title + ' · ' + year
}
export default async function AlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const album = await getAlbum((await params).slug)
  if (!album) notFound()
  const source = legacyAlbumLink(album.sourceURL)
  const program = typeof album.program === 'object' ? album.program : null
  const linked = album.session && typeof album.session === 'object' ? album.session : null
  const page = pageNumber((await searchParams).page)
  const [photos, links] = await Promise.all([
    albumItems(album.id, page),
    program && !linked ? sessionLinks([program.id]) : null,
  ])
  const session = linked ? '/sessions/' + linked.id : program && links?.get(program.id)
  return (
    <>
      <PageHead
        title={albumHeading(album)}
        art={theme(program?.themeKey).accent}
        back="/photos"
        backLabel="Фото и видео"
      />
      {program && (
        <nav className="subnav" aria-label="Ссылки альбома">
          <Link href={session || '/sessions'}>{session ? program.title : 'Все проекты'}</Link>
          <Link href={'/photos?program=' + program.slug}>Все альбомы по теме</Link>
        </nav>
      )}
      {album.description && <p>{album.description}</p>}
      {source && (
        <p>
          <a href={source}>Исходный альбом</a>
        </p>
      )}
      <Gallery
        rows={photos.docs}
        preview={Boolean((await reader()).user)}
        album={{ slug: album.slug, page, total: photos.totalDocs, pageSize: albumPageSize }}
      />
      {(photos.prevPage || photos.nextPage) && (
        <nav className="pagination" aria-label="Страницы альбома">
          {photos.prevPage && (
            <Link rel="prev" href={'?page=' + photos.prevPage}>
              Предыдущие фотографии
            </Link>
          )}
          {photos.nextPage && (
            <Link rel="next" href={'?page=' + photos.nextPage}>
              Следующие фотографии
            </Link>
          )}
        </nav>
      )}
    </>
  )
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { slug } = await params
  const data = await getAlbum(slug)
  return (
    data && {
      title: albumHeading(data),
      alternates: {
        canonical: listURL('/photos/' + slug, { page: pageNumber((await searchParams).page) }),
      },
    }
  )
}
