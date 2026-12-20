import { RichText } from '@payloadcms/richtext-lexical/react'
import { LinkJSXConverter } from '@payloadcms/richtext-lexical/react'
import { PageHead } from '../journal'
import Link from 'next/link'
import { sections } from '@/lib/content/site'
import type { Page } from '@/payload-types'
import { Downloads, Pictures } from '../attachments'
export function Guide({ guide }: { guide: Page }) {
  const body = guide.body
  const first = body?.root.children[0]
  const text =
    first?.type === 'paragraph' &&
    Array.isArray(first.children) &&
    first.children.length === 1 &&
    first.children[0]?.type === 'text' &&
    first.children[0].text
  const content =
    body && typeof text === 'string' && text.trim() === guide.title.trim()
      ? { ...body, root: { ...body.root, children: body.root.children.slice(1) } }
      : body
  return (
    <article>
      <PageHead
        title={guide.title}
        art="envelope"
        back={guide.section === 'about' ? '/about' : '/info'}
        backLabel={guide.section === 'about' ? sections.about : sections.info}
      />
      {content && (
        <RichText
          data={content}
          converters={({ defaultConverters }) => ({
            ...defaultConverters,
            ...LinkJSXConverter({
              internalDocToHref: ({ linkNode }) => {
                const doc = linkNode.fields.doc?.value
                return doc && typeof doc === 'object' && 'slug' in doc
                  ? '/' + ('section' in doc ? doc.section : 'parents') + '/' + doc.slug
                  : '/info'
              },
            }),
          })}
        />
      )}
      <Pictures files={guide.images} />
      <Downloads documents={guide.documents} />
      <nav className="subnav" aria-label="Другие материалы">
        {guide.section === 'about' ? (
          <Link href="/info">Условия и документы</Link>
        ) : (
          <Link href="/about">О нас</Link>
        )}
        <Link href="/sessions">Наши проекты</Link>
        <Link href="/contact">Контакты</Link>
      </nav>
    </article>
  )
}
