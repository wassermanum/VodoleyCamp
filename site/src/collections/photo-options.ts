import { sql } from '@payloadcms/db-postgres'
import type { Endpoint } from 'payload'

// The picker needs draft project names too. Never return the draft records themselves.
export const libraryOptions: Endpoint = {
  path: '/library-options',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return Response.json({ error: 'Войдите в редакцию.' }, { status: 401 })
    const session = Number(req.query.session)
    const common = {
      req,
      user: req.user,
      draft: true,
      overrideAccess: false,
      depth: 0,
      pagination: false,
      sort: 'title',
      select: { title: true },
    } as const
    const [programs, courses, years, shift] = await Promise.all([
      req.payload.find({ ...common, collection: 'programs' }),
      req.payload.find({ ...common, collection: 'courses' }),
      req.payload.db.drizzle.execute(
        sql`SELECT DISTINCT photo_year::int AS year FROM media WHERE photo_year IS NOT NULL ORDER BY year DESC`,
      ),
      Number.isSafeInteger(session) && session > 0
        ? req.payload.findByID({
            req,
            user: req.user,
            overrideAccess: false,
            depth: 0,
            draft: true,
            collection: 'sessions',
            id: session,
            disableErrors: true,
            select: { season: true },
          })
        : null,
    ])
    const title = ({ id, title }: { id: number; title?: string | null }) => ({
      id,
      title: title || 'Без названия №' + id,
    })
    return Response.json(
      {
        years: years.rows.map((r) => Number(r.year)),
        programs: programs.docs.map(title),
        courses: courses.docs.map(title),
        season: shift?.season,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  },
}
