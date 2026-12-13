import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/legacy-route/route'
import { proxy } from '@/proxy'
import { generatePlan, type Inventory } from '@/lib/legacy/plan'
import { compile, legacyPath, type Rule } from '@/lib/legacy/routes'
import { resolveLegacy } from '@/lib/legacy/resolve'

vi.mock('payload', () => ({ getPayload: vi.fn() }))
vi.mock('@payload-config', () => ({ default: {} }))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})
const archive: Inventory = {
  pages: {
    '/': { kind: 'home' },
    '/contact/': { kind: 'contact' },
    '/about-us/': { kind: 'demo' },
    '/autumn-2026-1smena/': { kind: 'session', wp: 12735 },
    '/foto/gallery/осень-🚀/': { kind: 'album', fooId: 14043 },
    '/новость/': { kind: 'article', wp: 1 },
    '/blog/page/2/': { kind: 'blog', postIds: [1] },
    '/category/лагерь/': { kind: 'category', postIds: [1] },
    '/otzivi/': { kind: 'reviews', reviewIds: [2] },
  },
  redirect301: { '/foto/gallery/осень-🚀': '/foto/gallery/осень-🚀/' },
  endpoints: { doc: { url: '/docs/form.docx' } },
  http404: { '/old/': [] },
}
const drafts = [
  { source: '/autumn-2026-1smena/', importKey: 'legacy:sessions:wp-12735' },
  { source: '/foto/gallery/осень-🚀/', importKey: 'legacy:album:14043' },
  { source: '/новость/', importKey: 'legacy:news:wp-1' },
  { source: '/otzivi/', importKey: 'legacy:review:2' },
]
const plan = generatePlan(archive, drafts)
const mock = () => {
  const find = vi.fn()
  const count = vi.fn()
  const db = { find, count } as unknown as Payload
  vi.mocked(getPayload).mockResolvedValue(db)
  return { db, find, count }
}
const session: Rule = {
  kind: 'detail',
  collection: 'sessions',
  key: 'vodoleycamp:session:autumn-2026-1smena',
}
describe('Карта старого сайта', () => {
  it('проверяет все страницы и варианты ссылок, исключает DOCX и битые пути', () => {
    const rules = compile(plan)
    expect(plan.routes).toHaveLength(Object.keys(archive.pages).length)
    expect(plan.excluded.documents).toEqual(['/docs/form.docx'])
    expect(plan.excluded.broken).toEqual(['/old/'])
    expect(plan.aliases).toEqual(['/foto/gallery/осень-🚀'])
    expect(rules.size).toBe(6)
    expect(rules.get('/autumn-2026-1smena')).toEqual(session)
    expect(rules.get('/foto/gallery/осень-🚀')).toMatchObject({
      key: 'vodoleycamp:album:hogwarts-2024',
    })
    expect(rules.get('/category/лагерь')).toMatchObject({
      category: 'лагерь',
      keys: ['legacy:news:wp-1'],
    })
    expect(() => generatePlan(archive, drafts.slice(1))).toThrow(/источник/)
    expect(() =>
      generatePlan({ ...archive, redirect301: { '/old2/': '/новость/' } }, drafts),
    ).toThrow(/переход/)
  })
  it('не допускает циклы, зарезервированные адреса, неподходящие ключи и неоднозначность', () => {
    for (const source of [
      '/news/old/',
      '/sessions/1',
      '/api/media/file/a',
      '/contact',
      '/legacy-route',
      '/',
    ]) {
      expect(() => compile({ version: 1, routes: [{ path: source, rule: session }] })).toThrow()
    }
    expect(() =>
      compile({
        version: 1,
        routes: [
          { path: '/old/', rule: session },
          { path: '/old', rule: session },
        ],
      }),
    ).toThrow()
    expect(() =>
      compile({
        version: 1,
        routes: [
          {
            path: '/old/',
            rule: {
              kind: 'detail',
              collection: 'news',
              key: 'legacy:people:wp-12',
            },
          },
        ],
      }),
    ).toThrow()
    expect(() =>
      compile({
        version: 1,
        routes: [
          {
            path: '/old/',
            rule: {
              kind: 'detail',
              collection: 'news',
              key: 'https://elsewhere.test',
            },
          },
        ],
      }),
    ).toThrow()
  })
  it('одинаково читает кириллицу, составные эмодзи и варианты со слешем', () => {
    const source = '/пример/🕵‍♂'
    expect(legacyPath(encodeURI(source + '/'))).toBe(source)
    expect(legacyPath(source)).toBe(source)
    for (const invalid of [
      '//site',
      '/%2fother',
      '/%5C',
      '/%252F',
      '/x/../y',
      '/%x',
      '/file.docx',
      '/abc?redirect=home',
    ]) {
      expect(legacyPath(invalid)).toBeNull()
    }
  })
})
describe('Разрешение адреса для посетителя', () => {
  it('принимает только опубликованные заезды и не использует статичный ID', async () => {
    const { db, find } = mock()
    find
      .mockResolvedValueOnce({ docs: [{ id: 65 }] })
      .mockResolvedValueOnce({ docs: [{ id: 65, _status: 'published' }] })
    expect(await resolveLegacy(db, session)).toBe('/sessions/65')
    expect(find).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        overrideAccess: false,
        draft: false,
        where: { id: { equals: 65 } },
      }),
    )
    find.mockResolvedValueOnce({ docs: [{ id: 65 }] }).mockResolvedValueOnce({ docs: [] })
    expect(await resolveLegacy(db, session)).toBeNull()
    find
      .mockResolvedValueOnce({ docs: [{ id: 65 }] })
      .mockResolvedValueOnce({ docs: [{ id: 65, _status: 'draft' }] })
    expect(await resolveLegacy(db, session)).toBeNull()
  })
  it('требует доступную фотографию и перепроверяет допуск', async () => {
    const { db, find, count } = mock()
    const album = compile(plan).get('/foto/gallery/осень-🚀')!
    find.mockResolvedValue({ docs: [{ id: 23, slug: 'autumn', _status: 'published' }] })
    count.mockResolvedValueOnce({ totalDocs: 1 }).mockResolvedValueOnce({ totalDocs: 0 })
    expect(await resolveLegacy(db, album)).toBe('/photos/autumn')
    expect(await resolveLegacy(db, album)).toBeNull()
    expect(count).toHaveBeenLastCalledWith({
      collection: 'album-items',
      overrideAccess: false,
      where: { album: { equals: 23 } },
    })
  })
  it('учитывает новую пагинацию, рубрику и исключает снятые с публикации материалы', async () => {
    const { db, find } = mock()
    const category = compile(plan).get('/category/лагерь')!
    find.mockResolvedValueOnce({ docs: [{ id: 25 }] }).mockResolvedValueOnce({
      docs: Array.from({ length: 25 }, (_, i) => ({ id: i + 1 })),
    })
    expect(await resolveLegacy(db, category)).toBe(
      '/news?category=' + encodeURIComponent('лагерь') + '&page=3',
    )
    expect(find).toHaveBeenLastCalledWith(
      expect.objectContaining({ overrideAccess: false, where: { category: { equals: 'лагерь' } } }),
    )
    find.mockResolvedValueOnce({ docs: [{ id: 25 }] }).mockResolvedValueOnce({ docs: [{ id: 1 }] })
    expect(await resolveLegacy(db, category)).toBeNull()
  })
  it('не включает неполную подборку и не строит путь из недопустимого slug', async () => {
    const { db, find, count } = mock()
    const summer: Rule = {
      kind: 'summer',
      year: 2026,
      keys: ['legacy:sessions:wp-1', 'legacy:sessions:wp-2'],
    }
    find.mockResolvedValue({ docs: [{ id: 1 }, { id: 2 }] })
    count.mockResolvedValueOnce({ totalDocs: 1 }).mockResolvedValueOnce({ totalDocs: 2 })
    expect(await resolveLegacy(db, summer)).toBeNull()
    expect(await resolveLegacy(db, summer)).toBe('/seasons/2026/summer')
    find.mockResolvedValue({ docs: [{ id: 3, slug: '../sessions/15', _status: 'published' }] })
    expect(await resolveLegacy(db, compile(plan).get('/новость')!)).toBeNull()
  })
})

describe('Явное включение переходов', () => {
  const page = 'https://camp.test/autumn-2026-1smena?target=https://elsewhere.test'
  it('отключает карту по умолчанию и в пробной сборке, включая прямой вызов обработчика', async () => {
    const request = new NextRequest(page, { headers: { LEGACY_ROUTES_FILE: '/tmp/legacy.json' } })
    for (const trial of ['0', '1']) {
      vi.stubEnv('TRIAL_BUILD', trial)
      vi.stubEnv('LEGACY_ROUTES_FILE', trial === '1' ? path.resolve('ignored.json') : '')
      expect(proxy(request).headers.get('x-middleware-rewrite')).toBeNull()
      expect(
        (await GET(new Request('https://camp.test/legacy-route?source=/autumn-2026-1smena')))
          .status,
      ).toBe(404)
      expect(getPayload).not.toHaveBeenCalled()
    }
  })
  it('обрабатывает только известные GET/HEAD и создаёт относительный переход без параметров запроса', async () => {
    const file = path.join(process.env.LOCAL_STORAGE_ROOT!, 'legacy.json')
    writeFileSync(file, JSON.stringify(plan))
    vi.stubEnv('LEGACY_ROUTES_FILE', file)
    vi.stubEnv('TRIAL_BUILD', '0')
    const { find } = mock()
    find.mockResolvedValue({ docs: [{ id: 17, _status: 'published' }] })
    const result = proxy(new NextRequest(page, { headers: { 'x-vodoley-path': '/injected' } }))
    const rewrite = result.headers.get('x-middleware-rewrite')
    expect(rewrite).not.toBeNull()
    expect(new URL(rewrite!).search).toBe('')
    const source = result.headers.get('x-middleware-request-x-vodoley-path')
    expect(source).toBe('/autumn-2026-1smena')
    const response = await GET(new Request(rewrite!, { headers: { 'x-vodoley-path': source! } }))
    expect(response.status).toBe(307)
    expect(response.headers.get('Location')).toBe('/sessions/17')
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(
      proxy(new NextRequest(page, { method: 'HEAD' })).headers.get('x-middleware-rewrite'),
    ).toBeTruthy()
    expect(
      proxy(new NextRequest(page, { method: 'POST' })).headers.get('x-middleware-rewrite'),
    ).toBeNull()
    for (const p of [
      '/contact',
      '/wp-content/uploads/test.jpg',
      '/docs/form.docx',
      '/old/',
      '/admin',
      '/not-listed',
    ]) {
      expect(
        proxy(new NextRequest('https://camp.test' + p)).headers.get('x-middleware-rewrite'),
      ).toBeNull()
    }
  })
})
