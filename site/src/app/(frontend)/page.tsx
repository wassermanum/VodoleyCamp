import { listPrograms, nextSessions } from '@/lib/content/catalog'
import { ProgramList, SessionList } from './lists'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const now = new Date()
  const rows = await nextSessions(now)
  return (
    <>
      <h1>Тематические смены лагеря «Водолей»</h1>
      {rows.length ? (
        <section>
          <h2>Ближайшие заезды</h2>
          <SessionList rows={rows} now={now} />
        </section>
      ) : (
        <section>
          <p>Новые даты пока не объявлены.</p>
          <h2>Программы лагеря</h2>
          <ProgramList rows={(await listPrograms()).docs} />
        </section>
      )}
    </>
  )
}
