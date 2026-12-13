import type { Program } from '@/payload-types'
import Link from 'next/link'
import { ProgramDetails } from './details'
import { AlbumList } from '../photos/album-list'
import { listAlbums } from '@/lib/content/photos'
import { pageNumber, programSchedule } from '@/lib/content/catalog'
import { SessionList } from '../lists'
import { listURL } from '../query'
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
  const [future, past, albums] = await Promise.all([
    programSchedule(program.id, now, false, page),
    programSchedule(program.id, now, true, archivePage),
    listAlbums({ program: { equals: program.id } }),
  ])
  const scheduleURL = (p: number, archive: number) => listURL('', { page: p, archive }) || '?page=1'
  return (
    <>
      <ProgramDetails
        program={program}
        datesLabel={
          future.rows.length || page > 1
            ? 'К датам заездов'
            : past.rows.length
              ? 'К архиву заездов'
              : 'Узнать о новых датах'
        }
      />
      <section id="dates">
        <h2>Расписание</h2>
        {future.rows.length ? (
          <SessionList rows={future.rows} now={now} />
        ) : page > 1 ? (
          <p>На этой странице больше нет дат.</p>
        ) : (
          <div className="empty">
            <p>Новые даты пока не объявлены.</p>
            <Link href="/contact">Уточнить сроки в лагере</Link>
            <Link href="/programs#filter">Выбрать другую смену</Link>
          </div>
        )}
        {(page > 1 || future.more) && (
          <nav className="pagination" aria-label="Страницы расписания">
            {page > 1 && (
              <Link href={scheduleURL(page - 1, archivePage) + '#dates'}>Предыдущие даты</Link>
            )}
            {future.more && (
              <Link href={scheduleURL(page + 1, archivePage) + '#dates'}>Следующие даты</Link>
            )}
          </nav>
        )}
      </section>
      {(past.rows.length > 0 || archivePage > 1) && (
        <section id="archive">
          <h2>Архив заездов</h2>
          {past.rows.length ? (
            <SessionList rows={past.rows} now={now} />
          ) : (
            <p>На этой странице больше нет дат.</p>
          )}
          {(archivePage > 1 || past.more) && (
            <nav className="pagination" aria-label="Страницы архива">
              {archivePage > 1 && (
                <Link href={scheduleURL(page, archivePage - 1) + '#archive'}>Позднее в архиве</Link>
              )}
              {past.more && (
                <Link href={scheduleURL(page, archivePage + 1) + '#archive'}>Ранее в архиве</Link>
              )}
            </nav>
          )}
        </section>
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
