import { Pagination } from '../pagination'
import { listURL } from '../query'
import Link from 'next/link'
import { PageHead } from '../journal'
import { pageNumber } from '@/lib/content/catalog'
import { listGuides } from '@/lib/content/editorial'
import { GuideLinks } from './guide-links'
export const dynamic = 'force-dynamic'
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return {
    title: 'Подготовка к поездке',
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
        title="Подготовка к поездке"
        back="/info"
        backLabel="Условия и документы"
        art="envelope"
      />
      {pages.docs.length ? <GuideLinks guides={pages.docs} /> : <p>Памятки пока готовятся.</p>}
      <Pagination result={pages} />
      <nav className="subnav" aria-label="Другие разделы">
        <Link href="/about">О нас</Link>
        <Link href="/venues">Базы отдыха</Link>
        <Link href="/contact">Контакты</Link>
      </nav>
    </>
  )
}
