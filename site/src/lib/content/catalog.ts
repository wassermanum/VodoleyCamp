import { reader } from './reader'
import { cache } from 'react'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { enrollment, localDay, seasons, validBookingURL } from './calendar'
import type { Session } from '@/payload-types'

export const publicRead = { draft: false, overrideAccess: false } as const
const db = () => getPayload({ config })
export type SessionCard = Pick<
  Session,
  | 'id'
  | 'program'
  | 'startDay'
  | 'endDay'
  | 'season'
  | 'timeZone'
  | 'price'
  | 'minAge'
  | 'maxAge'
  | 'bookingURL'
  | 'enrollment'
  | 'edition'
  | 'venueTitle'
  | 'venueLocality'
  | 'discounts'
  | 'discountUntil'
>
export function sessionDetails(session: SessionCard, now: Date) {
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
    discounts:
      !past && (!session.discountUntil || session.discountUntil >= today)
        ? session.discounts
        : null,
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
export async function listPrograms(page = 1, ids?: number[], includeArchived = false) {
  const where: Where = {}
  if (ids) where.id = { in: ids }
  if (!includeArchived) where.archived = { not_equals: true }
  return (await db()).find({
    collection: 'programs',
    ...(await reader()),
    depth: 1,
    page,
    limit: 24,
    sort: ['title', 'id'],
    where,
    select: { title: true, slug: true, summary: true, cover: true, themeKey: true },
  })
}
export const getProgram = cache(async (slug: string) => {
  const result = await (
    await db()
  ).find({
    collection: 'programs',
    ...(await reader()),
    depth: 1,
    where: { slug: { equals: slug } },
    limit: 1,
  })
  return result.docs[0]
})
export async function sessions(where: Where = {}, page = 1, order: 'asc' | 'desc' = 'asc') {
  return (await db()).find({
    collection: 'sessions',
    ...(await reader()),
    depth: 1,
    where,
    sort: [order === 'desc' ? '-startDay' : 'startDay', 'id'],
    limit: 24,
    page,
  })
}
export const getSession = cache(async (id: number) => {
  return (
    await (
      await db()
    ).find({
      collection: 'sessions',
      ...(await reader()),
      depth: 2,
      where: { id: { equals: id } },
      limit: 1,
    })
  ).docs[0]
})
type Filter = { season?: string; age?: number; year?: number; programIDs?: number[] }
function priority(row: SessionCard, now: Date) {
  const view = sessionDetails(row, now)
  if (row.enrollment === 'cancelled') return 6
  if (view.past) return 5
  if (view.booking) return 0
  if (row.startDay <= localDay(now, row.timeZone)) return 2
  return row.enrollment === 'full' ? 3 : row.enrollment === 'closed' ? 4 : 1
}

// Read only card fields, in batches independent of how many program cards are displayed.
// An explicit year includes its archive. Without a year past/cancelled dates stay in history.
export async function scheduleRows(
  now: Date,
  { season, age, year, programIDs }: Filter = {},
  withProgram = false,
) {
  if (programIDs && !programIDs.length) return []
  const and: Where[] = []
  if (season && Object.hasOwn(seasons, season)) and.push({ season: { equals: season } })
  if (age !== undefined)
    and.push({ minAge: { less_than_equal: age } }, { maxAge: { greater_than_equal: age } })
  if (programIDs) and.push({ program: { in: programIDs } })
  if (year)
    and.push({
      startDay: { greater_than_equal: year + '-01-01', less_than_equal: year + '-12-31' },
    })
  else
    and.push(
      {
        endDay: {
          greater_than_equal: new Date(now.getTime() - 86400000).toISOString().slice(0, 10),
        },
      },
      { enrollment: { not_equals: 'cancelled' } },
    )
  const rows: SessionCard[] = []
  const payload = await db()
  let page = 1
  for (;;) {
    const result = await payload.find({
      collection: 'sessions',
      ...(await reader()),
      depth: 1,
      limit: 100,
      page,
      sort: ['startDay', 'id'],
      where: { and },
      select: {
        program: true,
        startDay: true,
        endDay: true,
        timeZone: true,
        price: true,
        minAge: true,
        maxAge: true,
        bookingURL: true,
        enrollment: true,
        season: true,
        edition: true,
        venueTitle: true,
        venueLocality: true,
      },
      populate: { programs: { title: true, slug: true, archived: true } },
    })
    for (const row of result.docs) {
      // Use the reader's version of the linked program, including unpublished editor changes.
      if (!row.program || typeof row.program !== 'object') continue
      const { past } = sessionDetails(row, now)
      if (past ? !year : row.program.archived) continue
      rows.push(withProgram ? row : { ...row, program: row.program.id })
    }
    if (!result.nextPage) break
    page = result.nextPage
  }
  return rows.sort((a, b) => priority(a, now) - priority(b, now))
}
const programID = (s: SessionCard) => (typeof s.program === 'object' ? s.program.id : s.program)
export async function matchingPrograms(season?: string, age?: number, now = new Date()) {
  if (!season && age === undefined) return undefined
  return [...new Set((await scheduleRows(now, { season, age })).map(programID))]
}
export async function catalogPage(now: Date, page: number, filter: Filter) {
  const filtered = !!filter.season || filter.age !== undefined || !!filter.year
  const all = filtered ? await scheduleRows(now, filter) : undefined
  const ids = all ? [...new Set(all.map(programID))] : undefined
  const result = await listPrograms(page, ids, Boolean(filter.year))
  const groups = new Map<number, SessionCard[]>()
  const rows = all ?? (await scheduleRows(now, { programIDs: result.docs.map((p) => p.id) }))
  for (const row of rows) {
    const id = programID(row)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(row)
  }
  return { result, groups }
}
export function pageNumber(value?: string) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= 1 && n <= 100000 ? n : 1
}
export async function nextSessions(now: Date) {
  return (await scheduleRows(now, {}, true)).slice(0, 6)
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
