import type { Document, Media } from '@/payload-types'
import { Photo } from './photos/album-list'

export function Pictures({ files }: { files?: (Media | number)[] | null }) {
  const images = (files ?? []).filter((f): f is Media => !!f && typeof f === 'object' && !!f.url)
  return images.length ? (
    <div className="article-pictures">
      {images.map((file) => (
        <a key={file.id} href={file.url!}>
          <Photo file={file} size="card" />
        </a>
      ))}
    </div>
  ) : null
}

export function Downloads({ documents }: { documents?: (Document | number)[] | null }) {
  const docs = (documents ?? []).filter(
    (d): d is Document => !!d && typeof d === 'object' && !!d.url,
  )
  return docs.length ? (
    <section className="reading">
      <h2>Документы</h2>
      <ul>
        {docs.map((doc) => (
          <li key={doc.id}>
            <a href={doc.url!}>
              {doc.title} ({doc.filename?.toLowerCase().endsWith('.docx') ? 'DOCX' : 'PDF'})
            </a>
          </li>
        ))}
      </ul>
    </section>
  ) : null
}
