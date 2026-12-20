import { Fragment, type ReactNode } from 'react'
import type { Media, Program } from '@/payload-types'
import { Photo } from '../photos/album-list'
import { photos, TripGallery } from '../sessions/gallery'
import { SeasonArt, type Theme } from '../sessions/season'
import { ProgramImage } from '../lists'
import { viewerFrame } from '@/lib/content/viewer'
import { PhotoButton, PhotoGroup } from '../photos/viewer'

// The editor previews the same reusable material that families see inside a trip.
export function ProgramDetails({ program }: { program: Program }) {
  return (
    <>
      <header className="feature">
        <div>
          <p className="eyebrow">Предпросмотр программы</p>
          <h1>{program.title}</h1>
        </div>
        <div className="feature-image">
          <ProgramImage program={program} priority expandable />
        </div>
      </header>
      <ProgramContent program={program} />
    </>
  )
}

function PhotoRow({
  files,
  theme,
  index,
  offset,
}: {
  files: Media[]
  theme?: Theme | null
  index: number
  offset: number
}) {
  if (!files.length) return null
  return (
    <div className="trip-moments">
      {files.map((file, i) => (
        <PhotoButton key={file.id + '-' + i} index={offset + i} label={file.alt}>
          <Photo file={file} size="card" />
        </PhotoButton>
      ))}
      {index === 0 && <SeasonArt theme={theme} part="peek" />}
      {index === 1 && <SeasonArt theme={theme} part="breeze" />}
      {index === 3 && <SeasonArt theme={theme} part="token" />}
    </div>
  )
}

export function ProgramContent({
  program,
  theme,
  edition,
}: {
  program: Program
  theme?: Theme | null
  edition?: string | null
}) {
  const frames = photos(program.images)
  const activities = program.activities?.filter((item) => item.title) ?? []
  const activityPhotos = photos(activities.map((item) => item.image))
  const activityIndex = new Map(activityPhotos.map((file, i) => [file.id, i]))
  const gallery = photos(program.gallery)
  // Keep the editor's ordering. Supplement a short rail only with this program's
  // existing pictures. Clearing the gallery still hides the entire rail.
  const slides =
    gallery.length && gallery.length < 6
      ? photos([
          ...gallery,
          ...activities.map((item) => item.image),
          ...frames,
          program.cover,
        ]).slice(0, 6)
      : gallery
  const intro =
    program.summary && (program.summary !== edition || !program.legend) ? program.summary : null
  const blocks: ReactNode[] = []
  const seen = new Set<string>()
  function paragraphs(body?: string | null) {
    for (const text of body?.split(/(?:\r?\n){2,}/) ?? []) {
      const key = text.trim().replace(/\s+/g, ' ')
      if (key && !seen.has(key)) {
        seen.add(key)
        blocks.push(<p>{text.trim()}</p>)
      }
    }
  }
  paragraphs(intro)
  paragraphs(program.legend)
  if (activities.length)
    blocks.push(
      <>
        <h3>
          Чем займёмся
          <SeasonArt theme={theme} part="map" />
        </h3>
        <PhotoGroup frames={activityPhotos.map((file) => viewerFrame(file))}>
          <ul className="trip-activities">
            {activities.map((a, i) => (
              <li key={a.id || i}>
                {a.image && typeof a.image === 'object' && a.image.url && (
                  <PhotoButton
                    index={activityIndex.get(a.image.id)!}
                    label={a.image.alt || a.title}
                  >
                    <Photo file={a.image} size="card" />
                  </PhotoButton>
                )}
                <span>{a.title}</span>
                {a.description && <p>{a.description}</p>}
              </li>
            ))}
          </ul>
        </PhotoGroup>
      </>,
    )
  paragraphs(program.notes)
  if (!blocks.length) blocks.push(null)

  // Keep the first row next to the introduction. Distribute the rest in editorial order.
  const groups = Math.min(blocks.length, Math.ceil(frames.length / 4))
  const last = blocks.length > groups && slides.length ? blocks.length - 2 : blocks.length - 1
  const rows = new Map<number, { files: Media[]; index: number; offset: number }>()
  for (let i = 0; i < groups; i++) {
    const after = groups === 1 ? 0 : Math.round((i * last) / (groups - 1))
    const offset = Math.round((i * frames.length) / groups)
    rows.set(after, {
      index: i,
      offset,
      files: frames.slice(offset, Math.round(((i + 1) * frames.length) / groups)),
    })
  }
  return (
    <section className="trip-program" id="program">
      {program.eyebrow && <p className="eyebrow">{program.eyebrow}</p>}
      <div className="trip-heading">
        <h2>{program.legendTitle || 'О программе'}</h2>
        <SeasonArt theme={theme} part="sprig" />
      </div>
      <PhotoGroup frames={frames.map((file) => viewerFrame(file))}>
        {blocks.map((block, i) => (
          <Fragment key={i}>
            {block}
            {rows.has(i) && <PhotoRow theme={theme} {...rows.get(i)!} />}
          </Fragment>
        ))}
      </PhotoGroup>
      <TripGallery
        title="Фото программы"
        files={slides}
        ornament={<SeasonArt theme={theme} part="camera" />}
      />
    </section>
  )
}
