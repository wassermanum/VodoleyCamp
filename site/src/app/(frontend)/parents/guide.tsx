import { RichText } from '@payloadcms/richtext-lexical/react'
import { LinkJSXConverter } from '@payloadcms/richtext-lexical/react'
import { PageHead } from '../journal'
import Link from 'next/link'
import { sections } from '@/lib/content/site'
import type { Page } from '@/payload-types'
export function Guide({ guide }: { guide: Page }) {
  const docs = (guide.documents || []).flatMap((doc) =>
    doc && typeof doc === 'object' && doc.url ? [doc] : [],
  )
  return (
    <article>
      <PageHead
        title={guide.title}
        art="envelope"
        back={'/' + guide.section}
        backLabel={guide.section === 'parents' ? 'Родителям' : sections[guide.section]}
      />
      {guide.body && (
        <RichText
          data={guide.body}
          converters={({ defaultConverters }) => ({
            ...defaultConverters,
            ...LinkJSXConverter({
              internalDocToHref: ({ linkNode }) => {
                const doc = linkNode.fields.doc?.value
                return doc && typeof doc === 'object' && 'slug' in doc
                  ? '/' + ('section' in doc ? doc.section : 'parents') + '/' + doc.slug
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
                <a href={doc.url!}>
                  {doc.title} ({doc.filename?.toLowerCase().endsWith('.docx') ? 'DOCX' : 'PDF'})
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav className="subnav" aria-label="Другие материалы">
        {guide.section !== 'parents' && <Link href="/parents">Памятки родителям</Link>}
        {guide.section !== 'info' && <Link href="/info">Условия и документы</Link>}
        <Link href="/contact">Задать вопрос</Link>
      </nav>
    </article>
  )
}
