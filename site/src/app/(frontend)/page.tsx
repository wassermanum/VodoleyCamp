import { globalContent } from '@/lib/content/editorial'
import { listPrograms, nextSessions } from '@/lib/content/catalog'
import { ProgramList, SessionList } from './lists'
export const dynamic = 'force-dynamic'
export default async function Home() {
  const now = new Date()
  const [rows, home] = await Promise.all([nextSessions(now), globalContent('homepage')])
  return (
    <>
      <h1>{home.title || 'Тематические смены лагеря «Водолей»'}</h1>
      {home.intro && <p>{home.intro}</p>}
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
