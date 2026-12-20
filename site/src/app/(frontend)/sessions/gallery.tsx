import type { ReactNode } from 'react'
import { SeasonArt, type Theme } from './season'
import type { Media, Venue } from '@/payload-types'
import { Photo } from '../photos/album-list'
import { viewerFrame } from '@/lib/content/viewer'
import { PhotoButton, PhotoGroup } from '../photos/viewer'
import { PhotoRail } from './photo-rail'

export function photos(files?: (Media | number | null | undefined)[] | null) {
  const unique = new Map<number, Media>()
  for (const file of files ?? []) {
    if (file && typeof file === 'object' && file.url) unique.set(file.id, file)
  }
  return [...unique.values()]
}

export function TripGallery({
  title,
  files,
  ornament,
  priority = false,
}: {
  title: string
  ornament?: ReactNode
  files?: (Media | number)[] | null
  priority?: boolean
}) {
  const frames = photos(files)
  if (!frames.length) return null
  return (
    <PhotoGroup frames={frames.map((file) => viewerFrame(file))}>
      <PhotoRail ornament={ornament} title={title} count={frames.length}>
        {frames.map((file, i) => (
          <PhotoButton key={file.id} index={i} label={file.alt || title + ', фото ' + (i + 1)}>
            <Photo file={file} size="card" priority={priority && i === 0} />
          </PhotoButton>
        ))}
      </PhotoRail>
    </PhotoGroup>
  )
}

export function VenueContent({
  venue,
  accommodation,
  meals,
  showCover = false,
  theme,
}: {
  venue: Venue | null
  accommodation?: string | null
  meals?: string | null
  showCover?: boolean
  theme?: Theme | null
}) {
  const details = (
    [
      ['Проживание', accommodation?.trim() || venue?.lodging, 'pillow'],
      ['Питание', meals?.trim() || venue?.meals, 'mug'],
      ['Территория', venue?.grounds, 'grove'],
    ] as const
  ).filter(([, body]) => body?.trim())
  const gallery = photos(venue?.gallery)
  const cover = photos([venue?.cover])[0]
  if (showCover && cover && !gallery.some((f) => f.id === cover.id)) gallery.unshift(cover)
  return (
    <>
      {(venue?.description || theme) && (
        <div className="trip-prose">
          <SeasonArt theme={theme} part="cabin" />
          {venue?.description && (
            <div>
              {venue.description.split(/\n{2,}/).map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </div>
          )}
        </div>
      )}
      <TripGallery
        title="Фотографии базы"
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
