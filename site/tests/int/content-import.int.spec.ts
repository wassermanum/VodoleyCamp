import { randomUUID } from 'node:crypto'
import { getPayload } from 'payload'
import { expect, it } from 'vitest'
import config from '@payload-config'
import { additions } from '../../scripts/lib/content-records'
import { describe as describeTrip } from '../../scripts/lib/content-sections'
import { tripTerms } from '../../scripts/lib/trip-sections'
import { newsCategory } from '@/lib/content/site'

it('fills only missing fields, ignores generated row IDs and refuses to replace editor changes', () => {
  const draft = { team: [{ person: 4, role: 'Вожатый', id: 'a', title: null }], price: 0 }
  expect(additions(draft, { team: [{ role: 'Вожатый', person: 4 }], images: [3] }, 'trip')).toEqual(
    { images: [3] },
  )
  expect(() => additions(draft, { price: 10 }, 'trip')).toThrow('price')
  expect(() => additions({ images: [1, 2] }, { images: [2, 1] }, 'page')).toThrow('images')
  expect(newsCategory('announce')).toBe('Анонсы')
  expect(newsCategory('Новая рубрика')).toBe('Новая рубрика')
})

it('redistributes only an intact archive import, preserving manual changes and order', () => {
  const prior = { images: [3, 5, 6], included: 'Проезд' }
  const split = {
    images: [3],
    gallery: [5, 6],
    included: null,
    includedItems: [{ text: 'Проезд' }],
  }
  expect(additions(prior, split, 'trip', prior)).toEqual(split)
  expect(additions(split, split, 'trip', prior)).toEqual({})
  expect(() => additions({ images: [5, 3, 6] }, split, 'trip', prior)).toThrow('images')
  expect(additions({ included: 'Своё решение' }, { included: null }, 'trip', prior)).toEqual({})
})

it('keeps contradictory meal counts out of the structured terms', () => {
  const section = (section: number, ...lines: string[]) =>
    lines.map((text) => ({ section, text, type: 'p' }))
  const page = {
    path: '/spring-2027/',
    title: 'Выезд',
    kind: 'session',
    text: '',
    assets: [],
    blocks: [
      ...section(4, 'Программа', 'Введение', 'Об игре'),
      ...section(6, 'ПИТАНИЕ', '4-разовое питание'),
      ...section(7, 'В стоимость входит', 'Пятиразовое питание', 'Проживание'),
    ],
  }
  const result = describeTrip(page)
  expect(tripTerms(page, result).session.includedItems).toEqual([
    { text: 'Проживание' },
    { text: 'Питание' },
  ])
  expect(result.conflict).toBe(true)
  expect(result.session.included).toBe('Проживание')
  expect(result.session.accommodation).not.toContain('4-разовое')
})

it('protects the raw archive and keeps a private clip used in a draft on disk', async () => {
  const db = await getPayload({ config })
  const slug = randomUUID()
  // A single, synthetic 16 × 16 black frame in an MP4 container.
  const file = Buffer.from(
    'AAAAHGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQAAAAhmcmVlAAAAGW1kYXQAAAGzABAHAAABthYHGCPbfgAAAzBtb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAD6AABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACW3RyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAD6AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAEAAAABAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAA+gAAAAAAAEAAAAAAdNtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAEAAAABAAFXEAAAAAAAtaGRscgAAAAAAAAAAdmlkZQAAAAAAAAAAAAAAAFZpZGVvSGFuZGxlcgAAAAF+bWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABPnN0YmwAAADac3RzZAAAAAAAAAABAAAAym1wNHYAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAEAAQAEgAAABIAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY//8AAABgZXNkcwAAAAADgICATwABAASAgIBBIBEAAAAAAAIAAAAAiAWAgIAvAAABsAEAAAG1iRMAAAEAAAABIADEjYgADQCEAhRjAAABskxhdmM2MS4xOS4xMDAGgICAAQIAAAAUYnRydAAAAAAAAAIAAAAAiAAAABhzdHRzAAAAAAAAAAEAAAABAABAAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAAAUc3RzegAAAAAAAAARAAAAAQAAABRzdGNvAAAAAAAAAAEAAAAsAAAAYXVkdGEAAABZbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAsaWxzdAAAACSpdG9vAAAAHGRhdGEAAAABAAAAAExhdmY2MS43LjEwMA==',
    'base64',
  )
  try {
    await expect(
      db.find({ collection: 'archive-entries', overrideAccess: false }),
    ).rejects.toMatchObject({ status: 403 })
    const clip = await db.create({
      collection: 'clips',
      data: { title: 'Тест' },
      file: { name: slug + '.mp4', mimetype: 'video/mp4', data: file, size: file.length },
    })
    try {
      expect(
        (
          await db.find({
            collection: 'clips',
            overrideAccess: false,
            where: { id: { equals: clip.id } },
          })
        ).totalDocs,
      ).toBe(0)
      const video = await db.create({
        collection: 'videos',
        draft: true,
        data: { title: 'Тест', url: 'https://example.org/', clip: clip.id, _status: 'draft' },
      })
      try {
        await expect(db.delete({ collection: 'clips', id: clip.id })).rejects.toThrow(
          'Файл используется',
        )
      } finally {
        await db.delete({ collection: 'videos', id: video.id })
      }
    } finally {
      await db.delete({ collection: 'clips', id: clip.id })
    }
  } finally {
    await db.destroy()
  }
})
