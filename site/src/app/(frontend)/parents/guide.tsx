import { RichText } from '@payloadcms/richtext-lexical/react'
import { LinkJSXConverter } from '@payloadcms/richtext-lexical/react'
import { PageHead } from '../journal'
import type { Page } from '@/payload-types'
export function Guide({ guide }: { guide: Page }) {
  const docs = (guide.documents || []).flatMap((doc) =>
    doc && typeof doc === 'object' && doc.url ? [doc] : [],
  )
  return (
    <article>
      <PageHead title={guide.title} art="envelope" back="/parents" backLabel="Родителям" />
      {guide.body && (
        <RichText
          data={guide.body}
          converters={({ defaultConverters }) => ({
            ...defaultConverters,
            ...LinkJSXConverter({
              internalDocToHref: ({ linkNode }) => {
                const doc = linkNode.fields.doc?.value
                return doc && typeof doc === 'object' && 'slug' in doc
                  ? '/parents/' + doc.slug
                  : '/parents'
              },
            }),
          })}
        />
      )}
      {docs.length > 0 && (
        <section>
          <h2>Документы</h2>
          <ul>
            {docs.map((doc) => (
              <li key={doc.id}>
                <a href={doc.url!}>{doc.title} (PDF)</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
