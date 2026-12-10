import Link from 'next/link'
import Image from 'next/image'
import { AlbumList } from '../../photos/album-list'
import { listAlbums } from '@/lib/content/photos'
import { notFound } from 'next/navigation'
import { getProgram, pageNumber, programSchedule } from '@/lib/content/catalog'
import { SessionList } from '../../lists'
export const dynamic = 'force-dynamic'
export default async function ProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string; archive?: string }>
}) {
  const program = await getProgram((await params).slug)
  if (!program) notFound()
  const query = await searchParams
  const page = pageNumber(query.page)
  const archivePage = pageNumber(query.archive)
  const now = new Date()
  const [future, past] = await Promise.all([
    programSchedule(program.id, now, false, page),
    programSchedule(program.id, now, true, archivePage),
  ])
  const albums = await listAlbums({ program: { equals: program.id } })
  const cover = typeof program.cover === 'object' && program.cover
  return (
    <>
      <h1>{program.title}</h1>
      {cover && cover.url && (
        <Image
          unoptimized
          src={cover.sizes?.card?.url || cover.url}
          width={cover.width || 800}
          height={cover.height || 600}
          alt={cover.alt}
        />
      )}
      <p>{program.summary}</p>
      {program.legend && <p>{program.legend}</p>}
      {Boolean(program.activities?.length) && (
        <section>
          <h2>Занятия</h2>
          <ul>
            {program.activities?.map((a) => (
              <li key={a.id}>
                <strong>{a.title}</strong>
                <p>{a.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Расписание</h2>
        {future.rows.length ? (
          <SessionList rows={future.rows} now={now} />
        ) : (
          <p>Новые даты пока не объявлены.</p>
        )}
      </section>
      {past.rows.length > 0 && (
        <section>
          <h2>Архив заездов</h2>
          <SessionList rows={past.rows} now={now} />
        </section>
      )}
      {future.more && (
        <Link href={'?page=' + (page + 1) + '&archive=' + archivePage}>Следующие даты</Link>
      )}{' '}
      {past.more && (
        <Link href={'?page=' + page + '&archive=' + (archivePage + 1)}>Ранее в архиве</Link>
      )}
      {albums.docs.length > 0 && (
        <section>
          <h2>Фото прошедших смен</h2>
          <AlbumList albums={albums.docs} />
          {albums.hasNextPage && (
            <Link href={'/photos?program=' + program.slug}>Все альбомы программы</Link>
          )}
        </section>
      )}
    </>
  )
}
