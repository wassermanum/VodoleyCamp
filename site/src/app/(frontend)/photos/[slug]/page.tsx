import { theme } from '@/themes/programs'
import { legacyAlbumLink } from '@/lib/content/site'
import Link from 'next/link'
import { PageHead } from '../../journal'
import { notFound } from 'next/navigation'
import { pageNumber } from '@/lib/content/catalog'
import { albumItems, getAlbum } from '@/lib/content/photos'
import { Photo } from '../album-list'
export const dynamic = 'force-dynamic'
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
        title={album.title + ' · ' + album.year}
        art={
          theme(album.program && typeof album.program === 'object' ? album.program.themeKey : null)
            .accent
        }
        back="/photos"
        backLabel="Фотодневник"
      />
      {album.program && typeof album.program === 'object' && (
        <Link href={'/programs/' + album.program.slug}>{album.program.title}</Link>
      )}
      {album.description && <p>{album.description}</p>}
      {source && (
        <p>
          <a href={source}>Исходный альбом</a>
        </p>
      )}
      {photos.docs.length ? (
        <div className="gallery-grid">
          {photos.docs.map((row) => {
            const file = row.file
            if (!file || typeof file === 'number') return null
            return (
              <figure key={row.id}>
                <a href={file.sizes?.large?.url || file.url || undefined}>
                  <Photo file={file} size="thumbnail" />
                </a>
                {row.caption && <figcaption>{row.caption}</figcaption>}
              </figure>
            )
          })}
        </div>
      ) : (
        <p>Здесь пока нет опубликованных фотографий.</p>
      )}
      {photos.prevPage && <Link href={'?page=' + photos.prevPage}>Предыдущие фотографии</Link>}{' '}
      {photos.nextPage && <Link href={'?page=' + photos.nextPage}>Следующие фотографии</Link>}
    </>
  )
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await getAlbum(slug)
  return data && { title: data.title + ' · ' + data.year }
}
