import Link from 'next/link'
import type { Album, Media } from '@/payload-types'
import { viewerFrame } from '@/lib/content/viewer'
import { PhotoButton, PhotoGroup } from './viewer'

export function Photo({
  file,
  size,
  sizes = '(max-width: 640px) 96vw, (max-width: 1024px) 48vw, 560px',
  priority = false,
  expandable = false,
}: {
  file?: Media | number | null
  size: 'thumbnail' | 'card' | 'large'
  sizes?: string
  priority?: boolean
  expandable?: boolean
}) {
  if (!file || typeof file === 'number' || !file.url) return null
  const image = file.sizes?.[size]
  // An original narrower than the next generated size may be our only sharp option.
  const original = file.width && file.width <= 1600 ? file : undefined
  const variants = new Map<number, string>()
  for (const v of [file.sizes?.thumbnail, file.sizes?.card, file.sizes?.large, original]) {
    if (v?.url && v.width && !variants.has(v.width)) variants.set(v.width, v.url)
  }
  const picture = (
    // Payload generated the approved derivatives; do not proxy them via another image cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      srcSet={
        Array.from(variants, ([width, url]) => url + ' ' + width + 'w').join(', ') || undefined
      }
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      src={image?.url || file.url}
      width={image?.width || file.width || 360}
      height={image?.height || file.height || 270}
      alt={file.alt}
    />
  )
  if (!expandable) return picture
  return (
    <PhotoGroup frames={[viewerFrame(file)]}>
      <PhotoButton index={0} label={file.alt}>
        {picture}
      </PhotoButton>
    </PhotoGroup>
  )
}
export function AlbumList({
  albums,
  heading: Heading = 'h3',
}: {
  albums: Pick<Album, 'id' | 'slug' | 'title' | 'year' | 'cover'>[]
  heading?: 'h2' | 'h3'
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
            {!album.title.includes(String(album.year)) && <small>{album.year}</small>}
            <Heading>{album.title}</Heading>
          </Link>
        </li>
      ))}
    </ul>
  )
}
