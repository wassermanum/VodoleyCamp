import type { ReactNode } from 'react'
import { SeasonArt, type Theme } from './season'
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
  ornament,
}: {
  title: string
  ornament?: ReactNode
  files?: (Media | number)[] | null
}) {
  const frames = photos(files)
  if (!frames.length) return null
  return (
    <PhotoRail ornament={ornament} title={title} count={frames.length}>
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
  theme,
}: {
  venue: Venue
  accommodation?: string | null
  showCover?: boolean
  theme?: Theme | null
}) {
  const details = (
    [
      ['Проживание', accommodation || venue.lodging, 'pillow'],
      ['Питание', venue.meals, 'mug'],
      ['Территория', venue.grounds, 'grove'],
    ] as const
  ).filter(([, body]) => body?.trim())
  const gallery = photos(venue.gallery)
  const cover = photos([venue.cover])[0]
  if (showCover && cover && !gallery.some((f) => f.id === cover.id)) gallery.unshift(cover)
  return (
    <>
      {(venue.description || theme) && (
        <div className="trip-prose">
          <SeasonArt theme={theme} part="cabin" />
          {venue.description && (
            <div>
              {venue.description.split(/\n{2,}/).map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </div>
          )}
        </div>
      )}
      <TripGallery
        title="Фотографии места проведения"
        files={gallery}
        ornament={<SeasonArt theme={theme} part="breeze" />}
      />
      {!!details.length && (
        <dl className="venue-facts">
          {details.map(([title, body, part]) => (
            <div key={title}>
              <dt>
                <SeasonArt theme={theme} part={part} />
                {title}
              </dt>
              <dd>{body}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}
