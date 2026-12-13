import { randomInt } from 'node:crypto'
import { getPayload } from 'payload'
import { it, expect } from 'vitest'
import config from '@payload-config'
import { stageArchive } from '../../scripts/lib/stage-archive'
import { verifyCoverage, type Archive } from '../../scripts/lib/archive-input'
import { publicRead } from '@/lib/content/catalog'

const blank: Archive = {
  news: [],
  albums: [],
  people: [],
  sessions: [],
  courses: [],
  pages: [],
  reviews: [],
  venues: [],
}
const news = (wp: number) => ({
  source: '/item-' + wp + '/',
  importKey: 'legacy:news:wp-' + wp,
  publishedAt: '2026-01-03T18:00:00+00:00',
  title: 'Тестовая публикация',
  body: 'Текст',
})
const n = randomInt(10000000, 99000000)
it('detects an omitted entry and a swapped source before import', () => {
  const counts = Object.fromEntries(Object.keys(blank).map((k) => [k, k === 'news' ? 1 : 0]))
  const inventory = { ['/item-' + n + '/']: { kind: 'article', wp: n } }
  expect(() => verifyCoverage(blank, inventory, counts)).toThrow()
  expect(() =>
    verifyCoverage({ ...blank, news: [{ ...news(n), source: '/wrong/' }] }, inventory, counts),
  ).toThrow()
  expect(() => verifyCoverage({ ...blank, news: [news(n)] }, inventory, counts)).not.toThrow()
})

it('keeps archive drafts private, catches edits and rolls back earlier rows on conflict', async () => {
  const payload = await getPayload({ config })
  const source = { ...blank, news: [news(n)] }
  const selector = { importKey: { in: [news(n).importKey, news(n + 1).importKey] } }
  try {
    const result = await stageArchive(payload, source, true)
    const id = result.ids[news(n).importKey]
    expect(result.created).toBe(1)
    expect(
      (await payload.find({ collection: 'news', ...publicRead, where: { id: { equals: id } } }))
        .totalDocs,
    ).toBe(0)
    expect((await stageArchive(payload, source, false)).unchanged).toBe(1)
    await payload.update({
      collection: 'news',
      id,
      draft: true,
      data: { title: 'Правка редактора', _status: 'draft' },
    })
    await expect(
      stageArchive(payload, { ...blank, news: [news(n + 1), news(n)] }, true),
    ).rejects.toThrow('edited')
    const rows = await payload.find({ collection: 'news', where: selector, draft: true })
    expect(rows.docs.map((q) => q.title)).toEqual(['Правка редактора'])
  } finally {
    await payload.delete({ collection: 'news', where: selector })
    await payload.destroy()
  }
}, 60000)
