import Link from 'next/link'
import type { Album, Media } from '@/payload-types'
import Image from 'next/image'
export function Photo({
  file,
  size,
}: {
  file?: Media | number | null
  size: 'thumbnail' | 'card' | 'large'
}) {
  if (!file || typeof file === 'number' || !file.url) return null
  const image = file.sizes?.[size]
  return (
    <Image
      unoptimized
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
              <Photo file={album.cover} size="card" />
            </div>
            <small>{album.year}</small>
            <h3>{album.title}</h3>
          </Link>
        </li>
      ))}
    </ul>
  )
}
