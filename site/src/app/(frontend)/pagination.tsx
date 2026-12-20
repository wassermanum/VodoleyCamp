import Link from 'next/link'
export function Pagination({
  result,
  query = '',
  field = 'page',
  anchor,
}: {
  result: { prevPage?: number | null; nextPage?: number | null; page?: number; totalPages?: number }
  query?: string
  field?: string
  anchor?: string
}) {
  const url = (page: number) => {
    const q = new URLSearchParams(query)
    q.set(field, String(page))
    return '?' + q.toString() + (anchor ? '#' + anchor : '')
  }
  if (!result.prevPage && !result.nextPage) return null
  return (
    <nav className="pagination" aria-label="Страницы списка">
      {result.prevPage && (
        <Link rel="prev" href={url(result.prevPage)}>
          ← Назад
        </Link>
      )}
      {result.page && result.totalPages && result.page <= result.totalPages ? (
        <span aria-current="page">
          {result.page} из {result.totalPages}
        </span>
      ) : null}
      {result.nextPage && (
        <Link rel="next" href={url(result.nextPage)}>
          Далее →
        </Link>
      )}
    </nav>
  )
}
