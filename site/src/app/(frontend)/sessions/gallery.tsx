import type { Media, Venue } from '@/payload-types'
import { Photo } from '../photos/album-list'
import { PhotoRail } from './photo-rail'

export function photos(files?: (Media | number | null | undefined)[] | null) {
  return (files ?? []).filter((file): file is Media =>
    Boolean(file && typeof file === 'object' && file.url),
  )
}

export function TripGallery({
  title,
  files,
}: {
  title: string
  files?: (Media | number)[] | null
}) {
  const frames = photos(files)
  if (!frames.length) return null
  return (
    <PhotoRail title={title} count={frames.length}>
      {frames.map((file, i) => (
        <a
          key={file.id + '-' + i}
          href={file.url!}
          aria-label={file.alt || title + ', фото ' + (i + 1)}
        >
          <Photo file={file} size="card" />
        </a>
      ))}
    </PhotoRail>
  )
}

export function VenueContent({
  venue,
  accommodation,
  showCover = false,
}: {
  venue: Venue
  accommodation?: string | null
  showCover?: boolean
}) {
  const details = [
    ['Проживание', accommodation || venue.lodging],
    ['Питание', venue.meals],
    ['Территория', venue.grounds],
  ].filter(([, body]) => body?.trim())
  const gallery = photos(venue.gallery)
  const cover = photos([venue.cover])[0]
  if (showCover && cover && !gallery.some((f) => f.id === cover.id)) gallery.unshift(cover)
  return (
    <>
      {venue.description && (
        <div className="trip-prose">
          {venue.description.split(/\n{2,}/).map((text, i) => (
            <p key={i}>{text}</p>
          ))}
        </div>
      )}
      <TripGallery title="Фотографии места проведения" files={gallery} />
      {!!details.length && (
        <dl className="venue-facts">
          {details.map(([title, body]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{body}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}
