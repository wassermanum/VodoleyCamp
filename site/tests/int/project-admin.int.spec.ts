import { randomUUID } from 'node:crypto'
import { getPayload } from 'payload'
import { expect, it } from 'vitest'
import config from '@payload-config'
import type { User } from '@/payload-types'
import { projectPeriod } from '@/lib/content/calendar'
import { removeTestAccount } from './admin-fixture'

it('позволяет редактору назначить даты анонса, сохраняя служебные настройки администратора', async () => {
  const db = await getPayload({ config })
  const token = randomUUID()
  const accounts: User[] = []
  async function access(role: User['role']) {
    const user = await db.create({
      collection: 'users',
      data: {
        role,
        email: (role === 'admin' ? 'admin-' : 'editor-test-') + token + '@example.invalid',
        password: randomUUID(),
      },
    })
    accounts.push(user)
    return { user, overrideAccess: false, depth: 0 }
  }
  let programID: number | undefined
  let venueID: number | undefined
  try {
    const admin = await access('admin')
    const editor = await access('editor')
    expect(editor.user.role).toBe('editor')
    const program = await db.create({
      collection: 'programs',
      ...editor,
      data: {
        title: 'Городская смена',
        summary: 'Игра о путешествиях',
        slug: 'program-' + token,
        archived: true,
        themeKey: 'replacement',
        _status: 'published',
      },
    })
    programID = program.id
    expect(program).toMatchObject({ archived: false, themeKey: 'default' })
    const venue = await db.create({
      collection: 'venues',
      ...admin,
      data: { title: 'Клуб', locality: 'Москва', website: 'https://example.invalid/' },
    })
    venueID = venue.id
    const editedVenue = await db.update({
      collection: 'venues',
      ...editor,
      id: venueID,
      data: { website: 'https://changed.invalid/', meals: 'Завтрак' },
    })
    expect(editedVenue.website).toBeUndefined()
    expect(await db.findByID({ collection: 'venues', id: venueID, ...admin })).toMatchObject({
      meals: 'Завтрак',
      website: 'https://example.invalid/',
    })
    const announcement = await db.create({
      collection: 'sessions',
      ...editor,
      data: {
        program: programID,
        season: 'summer',
        plannedYear: 2090,
        enrollment: 'announced',
        timeZone: 'Europe/London',
        dayCamp: true,
        _status: 'published',
      },
    })
    expect(announcement.timeZone).toBe('Europe/Moscow')
    expect(projectPeriod(announcement)).toBe('Лето 2090')
    const id = announcement.id
    const option = await db.findByID({
      collection: 'sessions',
      ...editor,
      id,
      select: { adminTitle: true },
    })
    expect(option.adminTitle).toBe('Городская смена · Лето 2090')
    await db.update({
      collection: 'sessions',
      ...admin,
      id,
      data: { sourceNotes: 'Сверено', timeZone: 'Asia/Vladivostok' },
    })
    const trip = await db.update({
      collection: 'sessions',
      ...editor,
      id,
      data: {
        venue: venueID,
        minAge: 8,
        maxAge: 11,
        startDay: '2090-06-01',
        endDay: '2090-06-07',
        loyaltyEnabled: true,
        discountUntil: '2090-05-22',
        remainingPlaces: 7,
        sourceNotes: 'Подмена',
        timeZone: 'Europe/London',
      },
    })
    expect(trip.sourceNotes).toBeUndefined()
    expect(await db.findByID({ collection: 'sessions', id, ...admin })).toMatchObject({
      startDay: '2090-06-01',
      endDay: '2090-06-07',
      discountUntil: '2090-05-22',
      plannedYear: null,
      remainingPlaces: 7,
      sourceNotes: 'Сверено',
      timeZone: 'Asia/Vladivostok',
    })
    await expect(
      db.update({ collection: 'sessions', ...editor, id, data: { enrollment: 'open' } }),
    ).rejects.toMatchObject({ data: { errors: [{ path: 'bookingURL' }] } })
  } finally {
    if (programID) {
      await db.delete({ collection: 'sessions', where: { program: { equals: programID } } })
      await db.delete({ collection: 'programs', id: programID })
    }
    if (venueID) await db.delete({ collection: 'venues', id: venueID })
    for (const user of accounts) await removeTestAccount(db, user)
    await db.destroy()
  }
}, 30000)
