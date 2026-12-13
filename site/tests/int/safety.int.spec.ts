import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import sharp from 'sharp'
import { albumItems, listAlbums } from '@/lib/content/photos'
import {
  getProgram,
  getSession,
  listPrograms,
  nextSessions,
  scheduleRows,
  sessionCatalog,
  sessionLinks,
  sessionTitle,
} from '@/lib/content/catalog'

let db: Payload
const slug = 'safety-' + randomUUID()
beforeAll(async () => {
  db = await getPayload({ config })
})
afterAll(async () => {
  await db.destroy()
})
it('guards files referenced by versions, drafts and public indexes, including bulk deletion', async () => {
  const png = await sharp({
    create: { width: 950, height: 600, channels: 3, background: '#abcdab' },
  })
    .png()
    .toBuffer()
  const file = { data: png, mimetype: 'image/png', name: slug + '.png', size: png.length }
  const media = await db.create({
    collection: 'media',
    data: { alt: 'Проверка', kind: 'illustration', source: slug, approved: true },
    file,
  })
  const paths = [media.filename, media.sizes?.thumbnail?.filename, media.sizes?.card?.filename]
  const digest = () =>
    Promise.all(
      paths.map(async (name) =>
        createHash('sha256')
          .update(await readFile(path.join(process.env.LOCAL_STORAGE_ROOT!, 'media', name!)))
          .digest('hex'),
      ),
    )
  const original = await digest()
  const album = await db.create({
    collection: 'albums',
    data: {
      slug,
      title: 'Летопись',
      general: true,
      year: 2013,
      photos: [{ file: media.id }],
      _status: 'draft',
    },
    draft: true,
  })
  try {
    const remove = () => db.delete({ collection: 'media', id: media.id })
    await expect(remove()).rejects.toThrow(/используется/)
    const renamed = await db.update({
      collection: 'albums',
      id: album.id,
      draft: true,
      data: { slug: slug + '-new' },
    })
    expect(renamed.slug).toBe(slug + '-new')
    await db.update({
      collection: 'albums',
      id: album.id,
      data: { _status: 'published', photos: [{ file: media.id }] },
    })
    expect((await listAlbums({ id: { equals: album.id } })).totalDocs).toBe(1)
    expect((await albumItems(album.id)).totalDocs).toBe(1)
    await expect(remove()).rejects.toThrow(/используется/)
    const bulk = await db.delete({ collection: 'media', where: { id: { equals: media.id } } })
    expect(bulk.errors).toHaveLength(1)
    expect((await albumItems(album.id)).totalDocs).toBe(1)
    await expect(
      db.update({ collection: 'albums', id: album.id, data: { slug } }),
    ).rejects.toThrow()
    await db.update({
      collection: 'albums',
      id: album.id,
      data: { _status: 'published', photos: [] },
    })
    await db.update({ collection: 'albums', id: album.id, data: { _status: 'draft' } })
    await expect(remove()).rejects.toThrow(/используется/)
    expect(await digest()).toEqual(original)
  } finally {
    await db.delete({ collection: 'albums', id: album.id })
  }
  await expect(
    db.update({
      collection: 'media',
      id: media.id,
      data: { approved: true },
      file: { ...file, name: slug + '-2.png' },
    }),
  ).rejects.toThrow(/новую запись/)
  expect(await digest()).toEqual(original)
  await db.delete({ collection: 'media', id: media.id })
}, 30000)

it('keeps archive, status, age and season separate and preserves venue names', async () => {
  const program = await db.create({
    collection: 'programs',
    data: { title: 'Тест', summary: 'Описание', slug, themeKey: 'default', _status: 'published' },
  })
  const venue = await db.create({
    collection: 'venues',
    data: { title: 'База', locality: 'Город' },
  })
  const now = new Date('2090-02-01T10:00:00Z')
  const base = {
    program: program.id,
    venue: venue.id,
    season: 'summer',
    timeZone: 'Europe/Moscow',
    minAge: 7,
    maxAge: 12,
    startDay: '2089-06-02',
    endDay: '2089-06-03',
    enrollment: 'full',
    _status: 'published',
  } as const
  try {
    for (let i = 0; i < 24; i++) await db.create({ collection: 'sessions', data: base, depth: 0 })
    for (let i = 0; i < 6; i++)
      await db.create({
        collection: 'sessions',
        data: { ...base, startDay: '2090-06-01', endDay: '2090-06-02' },
        depth: 0,
      })
    const upcoming = {
      ...base,
      startDay: '2090-07-01',
      endDay: '2090-07-14',
      enrollment: 'open',
    } as const
    await expect(db.create({ collection: 'sessions', data: upcoming })).rejects.toThrow(/ссылку/)
    const open = await db.create({
      collection: 'sessions',
      data: { ...upcoming, bookingURL: 'https://example.invalid/' },
    })
    expect(open.sessionTheme).toBe('neutral')
    const styled = await db.update({
      collection: 'sessions',
      id: open.id,
      data: { sessionTheme: 'winter' },
    })
    expect(styled.sessionTheme).toBe('winter')
    expect(styled.season).toBe('summer')
    await db.update({
      collection: 'sessions',
      id: open.id,
      draft: true,
      data: { sessionTheme: 'spring', _status: 'draft' },
    })
    expect((await getSession(open.id)).sessionTheme).toBe('winter')
    await db.update({ collection: 'venues', id: venue.id, data: { title: 'Новое имя' } })
    expect((await getSession(open.id)).venueTitle).toBe('База')
    expect((await nextSessions(now))[0].id).toBe(open.id)
    await db.create({
      collection: 'sessions',
      data: { ...base, enrollment: 'cancelled', startDay: '2089-09-01', endDay: '2089-09-05' },
    })
    const filter = { age: 11, season: 'summer', programIDs: [program.id] }
    const matches = await sessionCatalog(now, 1, filter)
    expect(matches.totalDocs).toBe(31)
    expect(matches.nextPage).toBe(2)
    expect(matches.docs[0].id).toBe(open.id)
    expect(sessionTitle({ ...matches.docs[0], edition: program.summary })).toBe(program.title)
    expect(sessionTitle({ ...matches.docs[0], edition: 'Июльский поход' })).toBe('Июльский поход')
    const remaining = await sessionCatalog(now, 2, filter)
    expect(remaining.prevPage).toBe(1)
    expect(remaining.nextPage).toBeNull()
    expect(new Set([...matches.docs, ...remaining.docs].map((s) => s.id)).size).toBe(31)
    expect((await sessionLinks([program.id], now)).get(program.id)).toBe('/sessions/' + open.id)
    expect(await scheduleRows(now, { year: 2089, programIDs: [program.id] })).toHaveLength(24)
    expect((await sessionCatalog(now, 1, { ...filter, age: 13 })).docs).toHaveLength(0)

    await db.update({ collection: 'programs', id: program.id, data: { archived: true } })
    expect((await listPrograms(1, [program.id])).totalDocs).toBe(0)
    expect((await sessionCatalog(now, 1, {})).docs.map((s) => s.program.id)).not.toContain(
      program.id,
    )
    expect((await nextSessions(now)).map((s) => s.id)).not.toContain(open.id)
    expect((await sessionCatalog(now, 1, filter)).docs).toHaveLength(0)
    expect(await scheduleRows(now, { year: 2090, programIDs: [program.id] })).toHaveLength(0)
    const archive = await sessionCatalog(now, 1, { ...filter, year: 2089 })
    expect(archive.docs).toHaveLength(24)
    expect(archive.totalDocs).toBe(24)
    expect((await sessionLinks([program.id], now)).get(program.id)).toBe(
      '/sessions/' + archive.docs[0].id,
    )
    expect((await getProgram(slug)).archived).toBe(true)
    expect((await getSession(open.id)).id).toBe(open.id)

    await db.update({ collection: 'programs', id: program.id, data: { archived: false } })
    expect((await nextSessions(now))[0].id).toBe(open.id)
  } finally {
    await db.delete({ collection: 'sessions', where: { program: { equals: program.id } } })
    await db.delete({ collection: 'programs', id: program.id })
    await db.delete({ collection: 'venues', id: venue.id })
  }
}, 30000)
