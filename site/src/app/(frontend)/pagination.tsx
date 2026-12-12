import Link from 'next/link'
export function Pagination({
  result,
  query = '',
  field = 'page',
}: {
  result: { prevPage?: number | null; nextPage?: number | null }
  query?: string
  field?: string
}) {
  const url = (page: number) => {
    const q = new URLSearchParams(query)
    q.set(field, String(page))
    return '?' + q.toString()
  }
  if (!result.prevPage && !result.nextPage) return null
  return (
    <nav className="pagination" aria-label="Страницы списка">
      {result.prevPage && (
        <Link rel="prev" href={url(result.prevPage)}>
          ← Назад
        </Link>
      )}
      {result.nextPage && (
        <Link rel="next" href={url(result.nextPage)}>
          Далее →
        </Link>
      )}
    </nav>
  )
}
