import type { Media } from '@/payload-types'
import { Photo } from './album-list'

type Frame = {
  id?: string | number | null
  file?: Media | number | null
  caption?: string | null
}

export function Gallery({ rows, preview = false }: { rows: Frame[]; preview?: boolean }) {
  if (!rows.length) return <p>Здесь пока нет опубликованных фотографий.</p>
  return (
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
            <a href={file.sizes?.large?.url || file.url}>
              <Photo file={file} size="thumbnail" priority={index === 0} />
            </a>
            {(caption || (preview && !file.approved)) && (
              <figcaption>
                {caption}
                {preview && !file.approved && ' (фото ожидает допуска)'}
              </figcaption>
            )}
          </figure>
        )
      })}
    </div>
  )
}
