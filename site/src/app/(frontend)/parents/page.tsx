import Link from 'next/link'
import { pageNumber } from '@/lib/content/catalog'
import { listGuides } from '@/lib/content/editorial'
export const dynamic = 'force-dynamic'
export default async function Parents({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const pages = await listGuides(pageNumber((await searchParams).page))
  return (
    <>
      <h1>Родителям</h1>
      {pages.docs.length ? (
        <ul>
          {pages.docs.map((p) => (
            <li key={p.id}>
              <Link href={'/parents/' + p.slug}>{p.title}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>Памятки пока готовятся.</p>
      )}
      {pages.nextPage && <Link href={'?page=' + pages.nextPage}>Следующие памятки</Link>}
    </>
  )
}
