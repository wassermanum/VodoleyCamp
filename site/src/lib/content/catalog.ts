import { reader } from './reader'
import { cache } from 'react'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import {
  enrollment,
  localDay,
  placesLabel,
  projectYear,
  seasons,
  validBookingURL,
  validPeriod,
} from './calendar'
import type { Program, Session } from '@/payload-types'

export const publicRead = { draft: false, overrideAccess: false } as const
const db = () => getPayload({ config })
export type SessionCard = Pick<
  Session,
  | 'id'
  | 'program'
  | 'startDay'
  | 'plannedYear'
  | 'dayCamp'
  | 'remainingPlaces'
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
export function sessionTitle(session: Pick<Session, 'edition' | 'program'>) {
  const program = typeof session.program === 'object' ? session.program : null
  const edition = session.edition?.trim()
  if (edition && edition !== program?.summary?.trim()) return edition
  return program?.title || edition || 'Проект'
}

function sessionWindow(session: SessionCard, now: Date) {
  const today = localDay(now, session.timeZone)
  const lastMonth = { winter: '12', spring: '05', summer: '08', autumn: '11' }[session.season]
  const past = session.endDay
    ? session.endDay < today
    : projectYear(session) + '-' + lastMonth < today.slice(0, 7)
  const started = Boolean(session.startDay && session.startDay <= today)
  const booking =
    session.startDay &&
    !started &&
    session.remainingPlaces !== 0 &&
    session.enrollment === 'open' &&
    validBookingURL(session.bookingURL)
      ? session.bookingURL
      : null
  return { today, past, started, booking }
}

export function sessionDetails(session: SessionCard, now: Date) {
  const { today, past, started, booking } = sessionWindow(session, now)
  const status =
    session.enrollment === 'cancelled'
      ? enrollment.cancelled
      : past
        ? 'Завершён'
        : started
          ? 'Идёт'
          : session.enrollment === 'full'
            ? enrollment.full
            : placesLabel(session.remainingPlaces)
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
const pageSize = 24
export async function listPrograms(page = 1, ids?: number[], includeArchived = false) {
  const where: Where = {}
  if (ids) where.id = { in: ids }
  if (!includeArchived) where.archived = { not_equals: true }
  return (await db()).find({
    collection: 'programs',
    ...(await reader()),
    depth: 1,
    page,
    limit: pageSize,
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
type Filter = {
  dayCamp?: boolean
  season?: string
  age?: number
  year?: number
  programIDs?: number[]
}
export type SessionRow = Omit<SessionCard, 'program'> & { program: Program }

function currentPriority(row: SessionCard, { started, booking }: ReturnType<typeof sessionWindow>) {
  if (!row.startDay) return 5
  if (booking) return 0
  if (started) return 2
  if (row.enrollment === 'full' || row.remainingPlaces === 0) return 3
  if (row.enrollment === 'closed') return 4
  return 1
}

// Keep the homepage, date filters, archive and old links on the same publication rules.
// Cards for a past session of an archived program require an explicit year or a direct link.
async function calendarRows(
  now: Date,
  { dayCamp, season, age, year, programIDs }: Filter,
  context: 'schedule' | 'catalog' | 'links' | 'projects',
) {
  if (programIDs && !programIDs.length) return []
  const and: Where[] = [{ enrollment: { not_equals: 'cancelled' } }]
  if (dayCamp === true) and.push({ dayCamp: { equals: true } })
  if (dayCamp === false)
    and.push({ or: [{ dayCamp: { equals: false } }, { dayCamp: { exists: false } }] })
  if (season && Object.hasOwn(seasons, season)) and.push({ season: { equals: season } })
  if (age !== undefined)
    and.push({ minAge: { less_than_equal: age } }, { maxAge: { greater_than_equal: age } })
  if (programIDs) and.push({ program: { in: programIDs } })
  if (year)
    and.push({
      or: [
        { startDay: { greater_than_equal: year + '-01-01', less_than_equal: year + '-12-31' } },
        { plannedYear: { equals: year } },
      ],
    })
  else if (context === 'schedule' || context === 'projects')
    and.push({
      or: [
        {
          endDay: {
            greater_than_equal: new Date(now.getTime() - 86400000).toISOString().slice(0, 10),
          },
        },
        { plannedYear: { greater_than_equal: now.getUTCFullYear() - 1 } },
      ],
    })
  const current: { row: SessionRow; priority: number }[] = []
  const history: SessionRow[] = []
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
        remainingPlaces: true,
        plannedYear: true,
        dayCamp: true,
        endDay: true,
        timeZone: true,
        price: true,
        minAge: true,
        maxAge: true,
        bookingURL: true,
        enrollment: true,
        season: true,
        edition: true,
        venue: true,
        venueTitle: true,
        venueLocality: true,
      },
      populate: {
        programs: { title: true, slug: true, summary: true, archived: true, themeKey: true },
        venues: { title: true, locality: true },
      },
    })
    for (const row of result.docs) {
      // Use the reader's version of the linked program, including unpublished editor changes.
      if (!row.program || typeof row.program !== 'object') continue
      if (!validPeriod(row) || !row.timeZone) continue
      const card = { ...row, program: row.program }
      const timing = sessionWindow(card, now)
      if (timing.past) {
        if (context === 'projects' || (!year && context === 'schedule')) continue
        if (!year && context === 'catalog' && card.program.archived) continue
        history.push(card)
      } else if (!card.program.archived) {
        if (row.venue && typeof row.venue === 'object') {
          card.venueTitle = row.venue.title
          card.venueLocality = row.venue.locality
        }
        current.push({ row: card, priority: currentPriority(card, timing) })
      }
    }
    if (!result.nextPage) break
    page = result.nextPage
  }
  const chronological = (s: SessionCard) =>
    s.startDay ||
    projectYear(s) + '-' + { winter: '01', spring: '03', summer: '06', autumn: '09' }[s.season]
  current.sort(
    (a, b) =>
      (context === 'projects' ? 0 : a.priority - b.priority) ||
      chronological(a.row).localeCompare(chronological(b.row)) ||
      a.row.id - b.row.id,
  )
  history.sort((a, b) => chronological(b).localeCompare(chronological(a)))
  return [...current.map(({ row }) => row), ...history]
}
export async function scheduleRows(now: Date, filter: Filter = {}, withProgram = false) {
  const rows = await calendarRows(now, filter, 'schedule')
  return withProgram ? rows : rows.map((row) => ({ ...row, program: row.program.id }))
}
export async function matchingPrograms(season?: string, age?: number, now = new Date()) {
  if (!season && age === undefined) return undefined
  const rows = await calendarRows(now, { season, age }, 'schedule')
  return [...new Set(rows.map((s) => s.program.id))]
}

// A program can span years and have multiple sessions. Prefer a bookable date,
// otherwise the best current date, then the most recent completed session.
export async function sessionLinks(programIDs: number[], now = new Date()) {
  const links = new Map<number, string>()
  const rows = await calendarRows(now, { programIDs: [...new Set(programIDs)] }, 'links')
  for (const { id, program } of rows) {
    if (!links.has(program.id)) links.set(program.id, '/sessions/' + id)
  }
  return links
}

// Resolve images once for the current page, never for the whole archive.
async function withCovers(rows: SessionRow[]) {
  if (!rows.length) return []
  const ids = [...new Set(rows.map((s) => s.program.id))]
  const { docs } = await listPrograms(1, ids, true)
  const covers = new Map(docs.map((p) => [p.id, p.cover]))
  return rows.map((row) => ({
    ...row,
    program: { ...row.program, cover: covers.get(row.program.id) },
  }))
}
export async function cityCourses(limit?: number) {
  const { docs } = await (
    await db()
  ).find({
    collection: 'courses',
    ...(await reader()),
    depth: 1,
    ...(limit ? { limit } : { pagination: false }),
    sort: ['sortOrder', 'title', 'id'],
    select: {
      title: true,
      slug: true,
      period: true,
      fee: true,
      remainingPlaces: true,
      groups: true,
      images: true,
    },
  })
  return docs
}
// City camps can have dated shifts, while studios use a recurring timetable.
export async function cityProjects(now: Date) {
  const [courses, shifts] = await Promise.all([
    cityCourses(),
    calendarRows(now, { dayCamp: true }, 'projects'),
  ])
  const rows: SessionRow[] = []
  for (let i = 0; i < shifts.length; i += pageSize)
    rows.push(...(await withCovers(shifts.slice(i, i + pageSize))))
  return { courses, rows }
}
export async function sessionCatalog(
  now: Date,
  page: number,
  filter: Filter,
  scope: 'catalog' | 'projects' = 'catalog',
) {
  const rows = await calendarRows(now, filter, scope)
  const totalPages = Math.ceil(rows.length / pageSize)
  const docs = await withCovers(rows.slice((page - 1) * pageSize, page * pageSize))
  return {
    docs,
    page,
    totalPages,
    totalDocs: rows.length,
    prevPage: page > 1 && page <= totalPages ? page - 1 : null,
    nextPage: page < totalPages ? page + 1 : null,
  }
}
export function pageNumber(value?: string) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= 1 && n <= 100000 ? n : 1
}
export async function nextSessions(now: Date) {
  const rows = await calendarRows(now, {}, 'schedule')
  return withCovers(rows.slice(0, 6))
}
