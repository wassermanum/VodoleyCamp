import { randomUUID } from 'node:crypto'
import { it, expect } from 'vitest'
import { getPayload } from 'payload'
import config from '@payload-config'
import { sessionCatalog, sessionDetails, cityProjects } from '@/lib/content/catalog'
import { placesLabel, projectPeriod, validPeriod } from '@/lib/content/calendar'

it('distinguishes an unknown, empty and counted set of places', () => {
  expect([undefined, 0, 1, 3, 7, 11, 21, 32, 115].map(placesLabel)).toEqual([
    'Наличие мест уточняется',
    'Мест нет',
    'Осталось 1 место',
    'Осталось 3 места',
    'Осталось 7 мест',
    'Осталось 11 мест',
    'Осталось 21 место',
    'Осталось 32 места',
    'Осталось 115 мест',
  ])
})
it('announces an undated season, separates city camps and excludes the past from projects', async () => {
  const db = await getPayload({ config })
  const slug = 'summer-' + randomUUID()
  const program = await db.create({
    collection: 'programs',
    data: { slug, title: slug, summary: 'Лето', themeKey: 'default', _status: 'published' },
  })
  const filter = { programIDs: [program.id], dayCamp: false }
  const when = new Date('2090-02-01T10:00:00Z')
  const base = {
    plannedYear: 2090,
    program: program.id,
    season: 'summer',
    enrollment: 'announced',
    timeZone: 'Europe/Moscow',
    _status: 'published',
  } as const
  try {
    for (const invalid of [
      { plannedYear: null },
      { plannedYear: 2027.5 },
      { remainingPlaces: -2 },
      { remainingPlaces: 1.9 },
      { startDay: '2090-07-14' },
      { enrollment: 'open' as const, bookingURL: 'https://example.invalid/' },
    ]) {
      await expect(
        db.create({ collection: 'sessions', data: { ...base, ...invalid } }),
      ).rejects.toThrow()
    }
    const row = await db.create({ collection: 'sessions', data: { ...base, remainingPlaces: 15 } })
    expect(validPeriod(row)).toBe(true)
    expect(projectPeriod(row)).toBe('Лето 2090')
    expect(sessionDetails(row, when).status).toBe('Осталось 15 мест')
    expect(sessionDetails(row, when).booking).toBeNull()
    const next = await db.create({ collection: 'sessions', data: { ...base, dayCamp: true } })
    expect((await cityProjects(when)).rows.map((s) => s.id)).toContain(next.id)
    expect((await sessionCatalog(when, 1, filter, 'projects')).docs.map((s) => s.id)).toEqual([
      row.id,
    ])
    expect((await sessionCatalog(when, 1, { ...filter, age: 10 }, 'projects')).totalDocs).toBe(0)
    expect(
      (await sessionCatalog(new Date('2090-09-10'), 1, { ...filter, year: 2090 }, 'projects'))
        .totalDocs,
    ).toBe(0)
  } finally {
    await db.delete({ collection: 'sessions', where: { program: { equals: program.id } } })
    await db.delete({ collection: 'programs', id: program.id })
    await db.destroy()
  }
}, 30000)
