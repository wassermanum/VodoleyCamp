import type { Media } from '@/payload-types'
import { viewerFrame, type ViewerAlbum } from '@/lib/content/viewer'
import { Photo } from './album-list'
import { PhotoButton, PhotoGroup } from './viewer'

type Frame = {
  id?: string | number | null
  file?: Media | number | null
  caption?: string | null
}

export function Gallery({
  rows,
  preview = false,
  album,
}: {
  rows: Frame[]
  preview?: boolean
  album?: ViewerAlbum
}) {
  if (!rows.length) return <p>Здесь пока нет опубликованных фотографий.</p>
  return (
    <PhotoGroup album={album} frames={rows.map(({ file, caption }) => viewerFrame(file, caption))}>
      <div className="gallery-grid">
        {rows.map(({ id, file, caption }, index) => {
          if (!file || typeof file === 'number' || !file.url) {
            return preview ? (
              <figure key={id ?? index}>
                <figcaption>Файл не выбран или недоступен.</figcaption>
              </figure>
            ) : null
          }
          return (
            <figure key={id ?? index}>
              <PhotoButton index={index} label={caption || file.alt}>
                <Photo file={file} size="thumbnail" priority={index === 0} />
              </PhotoButton>
              {caption && <figcaption>{caption}</figcaption>}
            </figure>
          )
        })}
      </div>
    </PhotoGroup>
  )
}
