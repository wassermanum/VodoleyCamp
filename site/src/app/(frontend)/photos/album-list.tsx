import Link from 'next/link'
import type { Album, Media } from '@/payload-types'

export function Photo({
  file,
  size,
}: {
  file?: Media | number | null
  size: 'thumbnail' | 'card' | 'large'
}) {
  if (!file || typeof file === 'number' || !file.url) return null
  const image = file.sizes?.[size]
  const variants = [file.sizes?.thumbnail, file.sizes?.card, file.sizes?.large].flatMap((v) =>
    v?.url && v.width ? [v.url + ' ' + v.width + 'w'] : [],
  )
  return (
    // Payload generated the approved derivatives; do not proxy them via another image cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      srcSet={variants.join(', ') || undefined}
      sizes="(max-width: 640px) 96vw, (max-width: 1024px) 48vw, 560px"
      loading="lazy"
      src={image?.url || file.url}
      width={image?.width || file.width || 360}
      height={image?.height || file.height || 270}
      alt={file.alt}
    />
  )
}
export function AlbumList({
  albums,
}: {
  albums: Pick<Album, 'id' | 'slug' | 'title' | 'year' | 'cover'>[]
}) {
  return (
    <ul className="albums">
      {albums.map((album) => (
        <li key={album.id}>
          <Link href={'/photos/' + album.slug}>
            <div className="photo-mat">
              {album.cover && typeof album.cover === 'object' ? (
                <Photo file={album.cover} size="card" />
              ) : (
                <span className="album-placeholder">Архив · {album.year}</span>
              )}
            </div>
            <small>{album.year}</small>
            <h3>{album.title}</h3>
          </Link>
        </li>
      ))}
    </ul>
  )
}
