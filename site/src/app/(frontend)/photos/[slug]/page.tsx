import { theme } from '@/themes/programs'
import { legacyAlbumLink } from '@/lib/content/site'
import Link from 'next/link'
import { PageHead } from '../../journal'
import { notFound } from 'next/navigation'
import { pageNumber } from '@/lib/content/catalog'
import { albumItems, getAlbum } from '@/lib/content/photos'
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
  const photos = await albumItems(album.id, pageNumber((await searchParams).page))
  return (
    <>
      <PageHead
        title={albumHeading(album)}
        art={
          theme(album.program && typeof album.program === 'object' ? album.program.themeKey : null)
            .accent
        }
        back="/photos"
        backLabel="Фотодневник"
      />
      {album.program && typeof album.program === 'object' && (
        <nav className="subnav" aria-label="Ссылки альбома">
          <Link href={'/programs/' + album.program.slug}>{album.program.title}</Link>
          {album.session && typeof album.session === 'object' && (
            <Link href={'/sessions/' + album.session.id}>К заезду</Link>
          )}
          <Link href={'/photos?program=' + album.program.slug}>Все альбомы программы</Link>
        </nav>
      )}
      {album.description && <p>{album.description}</p>}
      {source && (
        <p>
          <a href={source}>Исходный альбом</a>
        </p>
      )}
      <Gallery rows={photos.docs} preview={Boolean((await reader()).user)} />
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
