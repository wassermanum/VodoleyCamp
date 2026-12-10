import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { enrollment, localDay, seasons, validBookingURL } from './calendar'
import type { Session } from '@/payload-types'

export const publicRead = { draft: false, overrideAccess: false } as const
const db = () => getPayload({ config })
export function sessionDetails(session: Session, now: Date) {
  const today = localDay(now, session.timeZone)
  const past = session.endDay < today
  const started = session.startDay <= today
  const status =
    session.enrollment === 'cancelled'
      ? enrollment.cancelled
      : past
        ? 'Завершён'
        : started
          ? 'Идёт'
          : enrollment[session.enrollment as keyof typeof enrollment]
  const booking =
    !started && session.enrollment === 'open' && validBookingURL(session.bookingURL)
      ? session.bookingURL
      : null
  return {
    ...session,
    past,
    status,
    booking,
    priceText:
      session.price == null
        ? 'Стоимость уточняется'
        : session.price === 0
          ? 'Бесплатно'
          : new Intl.NumberFormat('ru-RU').format(session.price) + ' ₽',
  }
}
export async function listPrograms(page = 1, ids?: number[]) {
  return (await db()).find({
    collection: 'programs',
    ...publicRead,
    depth: 1,
    page,
    limit: 24,
    sort: ['title', 'id'],
    where: ids ? { id: { in: ids } } : undefined,
    select: { title: true, slug: true, summary: true, cover: true, themeKey: true },
  })
}
export async function getProgram(slug: string) {
  const result = await (
    await db()
  ).find({
    collection: 'programs',
    ...publicRead,
    depth: 1,
    where: { slug: { equals: slug } },
    limit: 1,
  })
  return result.docs[0]
}
export async function sessions(where: Where = {}, page = 1, order: 'asc' | 'desc' = 'asc') {
  return (await db()).find({
    collection: 'sessions',
    ...publicRead,
    depth: 1,
    where,
    sort: [order === 'desc' ? '-startDay' : 'startDay', 'id'],
    limit: 24,
    page,
  })
}
export async function getSession(id: number) {
  return (await sessions({ id: { equals: id } })).docs[0]
}
export async function matchingPrograms(season?: string, age?: number) {
  const filters: Where[] = []
  if (season && season in seasons) filters.push({ season: { equals: season } })
  if (age !== undefined)
    filters.push({ minAge: { less_than_equal: age } }, { maxAge: { greater_than_equal: age } })
  if (!filters.length) return undefined
  const payload = await db()
  const ids = new Set<number>()
  let page = 1
  for (;;) {
    const result = await payload.find({
      collection: 'sessions',
      ...publicRead,
      depth: 0,
      where: { and: filters },
      sort: 'id',
      limit: 100,
      page,
      select: { program: true },
    })
    for (const row of result.docs)
      ids.add(typeof row.program === 'number' ? row.program : row.program.id)
    if (!result.nextPage) return [...ids]
    page = result.nextPage
  }
}
export function pageNumber(value?: string) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= 1 && n <= 100000 ? n : 1
}
export async function nextSessions(now: Date) {
  // A local calendar can differ from UTC by a day. Narrow in SQL, then compare in the venue's zone.
  const earliest = new Date(now.getTime() - 86400000).toISOString().slice(0, 10)
  const rows: Session[] = []
  let page = 1
  while (rows.length < 6) {
    const result = await sessions({ endDay: { greater_than_equal: earliest } }, page)
    rows.push(
      ...result.docs.filter((s) => !sessionDetails(s, now).past && s.enrollment !== 'cancelled'),
    )
    if (!result.nextPage) break
    page = result.nextPage
  }
  return rows.slice(0, 6)
}

export async function programSchedule(
  id: number,
  now: Date,
  archive: boolean,
  requestedPage: number,
) {
  const edge = new Date(now.getTime() + (archive ? 1 : -1) * 86400000).toISOString().slice(0, 10)
  const where: Where = {
    and: [
      { program: { equals: id } },
      {
        endDay: archive ? { less_than_equal: edge } : { greater_than_equal: edge },
      },
    ],
  }
  const rows: Session[] = []
  const skip = (requestedPage - 1) * 24
  let matches = 0
  let page = 1
  for (;;) {
    const result = await sessions(where, page, archive ? 'desc' : 'asc')
    for (const row of result.docs) {
      if (sessionDetails(row, now).past !== archive) continue
      if (matches++ >= skip) rows.push(row)
      if (rows.length === 25) return { rows: rows.slice(0, 24), more: true }
    }
    if (!result.nextPage) return { rows, more: false }
    page = result.nextPage
  }
}
