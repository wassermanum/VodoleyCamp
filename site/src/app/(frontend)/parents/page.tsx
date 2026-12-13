import { Pagination } from '../pagination'
import { listURL } from '../query'
import Link from 'next/link'
import { PageHead } from '../journal'
import { pageNumber } from '@/lib/content/catalog'
import { listGuides } from '@/lib/content/editorial'
export const dynamic = 'force-dynamic'
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return {
    title: 'Родителям',
    alternates: { canonical: listURL('/parents', { page: pageNumber((await searchParams).page) }) },
  }
}
export default async function Parents({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const pages = await listGuides(pageNumber((await searchParams).page))
  return (
    <>
      <PageHead
        title="Родителям"
        intro="Собираемся в лагерь вместе. Здесь короткие памятки для первого выезда и для тех, кто уже ездил на смены."
        art="envelope"
      />
      {pages.docs.length ? (
        <ul className="guide-list">
          {pages.docs.map((p) => (
            <li key={p.id}>
              <Link href={'/parents/' + p.slug}>
                {p.title}
                <span aria-hidden="true">↗</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>Памятки пока готовятся.</p>
      )}
      <Pagination result={pages} />
      <nav className="subnav" aria-label="Другие разделы для родителей">
        <Link href="/info">Условия и документы</Link>
        <Link href="/venues">Базы отдыха</Link>
        <Link href="/contact">Контакты лагеря</Link>
      </nav>
    </>
  )
}
