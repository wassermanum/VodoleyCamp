import type { Program } from '@/payload-types'
import Link from 'next/link'
import { ProgramDetails } from './details'
import { AlbumList } from '../photos/album-list'
import { listAlbums } from '@/lib/content/photos'
import { pageNumber, programSchedule } from '@/lib/content/catalog'
import { SessionList } from '../lists'
export async function ProgramOverview({
  program,
  query = {},
}: {
  program: Program
  query?: { page?: string; archive?: string }
}) {
  const page = pageNumber(query.page)
  const archivePage = pageNumber(query.archive)
  const now = new Date()
  const [future, past] = await Promise.all([
    programSchedule(program.id, now, false, page),
    programSchedule(program.id, now, true, archivePage),
  ])
  const albums = await listAlbums({ program: { equals: program.id } })
  return (
    <>
      <ProgramDetails program={program} showDates />
      <section id="dates">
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
      {page > 1 && (
        <Link href={'?page=' + (page - 1) + '&archive=' + archivePage}>Предыдущие даты</Link>
      )}
      {archivePage > 1 && (
        <Link href={'?page=' + page + '&archive=' + (archivePage - 1)}>Позднее в архиве</Link>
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
