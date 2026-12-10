import Link from 'next/link'
import { notFound } from 'next/navigation'
import { pageNumber } from '@/lib/content/catalog'
import { albumItems, listAlbums } from '@/lib/content/photos'
import { Photo } from '../album-list'
export const dynamic = 'force-dynamic'
export default async function AlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const {
    docs: [album],
  } = await listAlbums({ slug: { equals: (await params).slug } })
  if (!album) notFound()
  const photos = await albumItems(album.id, pageNumber((await searchParams).page))
  return (
    <>
      <h1>
        {album.title} · {album.year}
      </h1>
      {typeof album.program === 'object' && (
        <Link href={'/programs/' + album.program.slug}>{album.program.title}</Link>
      )}
      {album.description && <p>{album.description}</p>}
      {album.sourceURL && (
        <p>
          <a href={album.sourceURL}>Исходный альбом</a>
        </p>
      )}
      {photos.docs.length ? (
        photos.docs.map((row) => {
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
        })
      ) : (
        <p>Здесь пока нет опубликованных фотографий.</p>
      )}
      {photos.prevPage && <Link href={'?page=' + photos.prevPage}>Предыдущие фотографии</Link>}{' '}
      {photos.nextPage && <Link href={'?page=' + photos.nextPage}>Следующие фотографии</Link>}
    </>
  )
}
