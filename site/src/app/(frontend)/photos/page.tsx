import { Pagination } from '../pagination'
import Link from 'next/link'
import { PageHead } from '../journal'
import { pageNumber, sessionLinks } from '@/lib/content/catalog'
import { listAlbums } from '@/lib/content/photos'
import { AlbumList } from './album-list'
import { MediaMenu } from './media-menu'
import { listURL, recordID, yearValue } from '../query'
export const dynamic = 'force-dynamic'
type Query = { page?: string; program?: string; session?: string; year?: string }
type Props = { searchParams: Promise<Query> }
function filters(q: Query) {
  const year = yearValue(q.year)
  const program =
    typeof q.program === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(q.program)
      ? q.program
      : undefined
  return {
    program,
    session: recordID(q.session),
    year: year && year >= 1900 ? year : undefined,
    page: pageNumber(q.page),
  }
}
export async function generateMetadata({ searchParams }: Props) {
  return {
    title: 'Фото и видео',
    alternates: { canonical: listURL('/photos', filters(await searchParams)) },
  }
}
export default async function Gallery({ searchParams }: Props) {
  const { program, year, page, session } = filters(await searchParams)
  const result = await listAlbums(
    {
      ...(program && { 'program.slug': { equals: program } }),
      ...(year && { year: { equals: year } }),
      ...(session && { session: { equals: session } }),
    },
    page,
  )
  const parameters = listURL('', { program, session, year })
  const first = result.docs[0]
  const related =
    program && first?.program && typeof first.program === 'object' ? first.program : null
  const target =
    session && first?.session && typeof first.session === 'object'
      ? '/sessions/' + session
      : related && (await sessionLinks([related.id])).get(related.id)
  return (
    <>
      <PageHead
        title="Фото и видео"
        intro={related?.title || (session ? 'Альбомы проекта' : undefined)}
        art="twig"
        back={target || undefined}
        backLabel="К проекту"
      />
      <MediaMenu current="photos" />
      <form
        key={parameters}
        className="filter"
        action="/photos#filter"
        id="filter"
        aria-label="Отбор альбомов"
      >
        {program && <input type="hidden" name="program" value={program} />}
        {session && <input type="hidden" name="session" value={session} />}
        <label>
          Год съёмки{' '}
          <input
            type="number"
            min="1900"
            max="9999"
            name="year"
            placeholder="Все годы"
            defaultValue={year}
          />
        </label>
        <button>Показать альбомы</button>
        {year && (program || session) && (
          <Link href={listURL('/photos', { program, session })}>За все годы</Link>
        )}
        {parameters && <Link href="/photos">Все альбомы</Link>}
      </form>
      {result.docs.length ? (
        <AlbumList albums={result.docs} heading="h2" />
      ) : (
        <p>{parameters ? 'Подходящих альбомов пока нет.' : 'Опубликованных альбомов пока нет.'}</p>
      )}
      <Pagination result={result} query={parameters} />
    </>
  )
}
