import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import {
  getProgram,
  getSession,
  listPrograms,
  matchingPrograms,
  nextSessions,
  publicRead,
  sessionDetails,
  sessions,
} from '@/lib/content/catalog'
import { isCalendarDay } from '@/lib/content/calendar'
import type { Program, Session, User, Venue } from '@/payload-types'
import { removeTestAccount } from './admin-fixture'

let db: Payload
let program: Program
let venue: Venue
let editor: User
const accounts: User[] = []
let first: Session
let second: Session
const slug = 'test-' + randomUUID()
const now = new Date('2038-10-01T10:00:00Z')
beforeAll(async () => {
  db = await getPayload({ config })
  editor = await db.create({
    collection: 'users',
    data: { email: slug + '@example.invalid', password: randomUUID(), role: 'editor' },
  })
  accounts.push(editor)
  // The initial account is promoted during bootstrap. Add a regular editor in that case.
  if (editor.role === 'admin') {
    editor = await db.create({
      collection: 'users',
      data: {
        email: 'editor-' + slug + '@example.invalid',
        password: randomUUID(),
        role: 'editor',
      },
    })
    accounts.push(editor)
  }
  venue = await db.create({
    collection: 'venues',
    data: { title: 'Тестовая база', locality: 'Тестовый город' },
  })
  const access = { user: editor, overrideAccess: false }
  program = await db.create({
    collection: 'programs',
    ...access,
    data: {
      slug,
      themeKey: 'default',
      title: 'Вымышленная программа',
      summary: 'Только для проверки',
      _status: 'published',
    },
  })
  const data = {
    timeZone: 'Europe/Moscow',
    program: program.id,
    venue: venue.id,
    startDay: '2038-10-10',
    endDay: '2038-10-12',
    season: 'autumn',
    minAge: 8,
    maxAge: 12,
    price: 2500,
    enrollment: 'open',
    bookingURL: 'https://example.invalid/',
    _status: 'published',
  } as const
  first = await db.create({ collection: 'sessions', ...access, data })
  second = await db.create({
    collection: 'sessions',
    ...access,
    data: {
      ...data,
      startDay: '2038-12-30',
      endDay: '2039-01-03',
      season: 'winter',
      minAge: 14,
      maxAge: 17,
    },
  })
})
afterAll(async () => {
  if (!db) return
  if (program) {
    await db.delete({ collection: 'sessions', where: { program: { equals: program.id } } })
    await db.delete({ collection: 'programs', id: program.id })
  }
  if (venue) await db.delete({ collection: 'venues', id: venue.id })
  for (const account of accounts.reverse()) await removeTestAccount(db, account)
  await db.destroy()
})

it('publishes the new price everywhere and preserves the other session and draft', async () => {
  await db.update({
    collection: 'sessions',
    id: first.id,
    draft: true,
    user: editor,
    overrideAccess: false,
    data: { price: 3500, _status: 'draft' },
  })
  expect((await getSession(first.id)).price).toBe(2500)
  await db.update({
    collection: 'sessions',
    id: first.id,
    user: editor,
    overrideAccess: false,
    data: { price: 3500, _status: 'published' },
  })
  expect((await getSession(first.id)).price).toBe(3500)
  expect((await sessions({ program: { equals: program.id } })).docs.map((s) => s.price)).toEqual([
    3500, 2500,
  ])
  expect((await nextSessions(now)).find((s) => s.id === first.id)?.price).toBe(3500)
  expect((await listPrograms(1, [program.id])).docs[0].slug).toBe(slug)
  expect(await matchingPrograms('autumn', 15)).not.toContain(program.id)
  expect(await matchingPrograms('winter', 15)).toContain(program.id)
})
it('uses the local day for archive, cancellation, ongoing trips and sign-up', () => {
  expect(sessionDetails(first, now).booking).toBe(first.bookingURL)
  const lastDay = new Date('2038-10-12T20:59:59Z')
  expect(sessionDetails(first, lastDay).status).toBe('Идёт')
  expect(sessionDetails(first, lastDay).booking).toBeNull()
  expect(sessionDetails(first, new Date(+lastDay + 1000)).past).toBe(true)
  expect(
    sessionDetails({ ...first, enrollment: 'cancelled' }, new Date(+lastDay + 1000)).status,
  ).toBe('Отменён')
  expect(sessionDetails({ ...first, enrollment: 'full' }, now).booking).toBeNull()
  expect(sessionDetails({ ...first, price: 0 }, now).priceText).toBe('Бесплатно')
  expect(sessionDetails({ ...first, price: null }, now).priceText).toBe('Стоимость уточняется')
  expect(isCalendarDay('2038-02-29')).toBe(false)
})
it('rejects invalid limits, denied writes and deletion of referenced records', async () => {
  for (const data of [
    { endDay: '2038-10-01' },
    { maxAge: 7 },
    { minAge: 13 },
    { startDay: '2038-11-01' },
    { price: -1 },
    { bookingURL: 'file:///local' },
  ]) {
    await expect(db.update({ collection: 'sessions', id: first.id, data })).rejects.toThrow()
  }
  await expect(
    db.update({ collection: 'sessions', id: first.id, ...publicRead, data: { price: 0 } }),
  ).rejects.toThrow()
  await expect(db.delete({ collection: 'venues', id: venue.id })).rejects.toThrow()
  await db.update({
    collection: 'users',
    id: editor.id,
    user: editor,
    overrideAccess: false,
    data: { role: 'admin' },
  })
  expect((await db.findByID({ collection: 'users', id: editor.id })).role).toBe('editor')
})
it('hides an unpublished program and both sessions from public readers', async () => {
  await db.update({
    collection: 'programs',
    id: program.id,
    draft: false,
    data: { _status: 'draft' },
  })
  expect(await getProgram(slug)).toBeUndefined()
  expect(await getSession(first.id)).toBeUndefined()
  expect(await getSession(second.id)).toBeUndefined()
})
