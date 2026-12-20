import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { getPayload } from 'payload'
import config from '@payload-config'
import { addressFromTitle } from '@/collections/addresses'
import type { User } from '@/payload-types'
import { removeTestAccount } from './admin-fixture'

it('превращает русские заголовки в короткие адреса без пробелов и кавычек', () => {
  expect(addressFromTitle('Школа «Огонёк» — 2027!', 'courses')).toBe('shkola-ogonyok-2027')
  expect(addressFromTitle('Съёмки в лагере', 'albums')).toBe('syomki-v-lagere')
  expect(addressFromTitle('☃️', 'news')).toBe('novost')
  const long = addressFromTitle('Фото '.repeat(60), 'albums')
  expect(long.length).toBeLessThanOrEqual(84)
  expect(long).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
})

it('создаёт постоянные адреса для редактора и сохраняет ручные адреса администратора и импорта', async () => {
  const db = await getPayload({ config })
  const token = randomUUID()
  const title = 'Скоро каникулы ' + token
  const slug = 'skoro-kanikuly-' + token
  const users: User[] = []
  type Collection = 'news' | 'courses' | 'pages' | 'people' | 'albums'
  const records: { collection: Collection; id: number }[] = []
  function remember<T extends { id: number }>(collection: Collection, row: T) {
    records.push({ collection, id: row.id })
    return row
  }

  try {
    const admin = await db.create({
      collection: 'users',
      data: { email: 'admin-' + token + '@example.invalid', password: randomUUID(), role: 'admin' },
    })
    users.push(admin)
    const editor = await db.create({
      collection: 'users',
      data: {
        email: 'editor-test-' + token + '@example.invalid',
        password: randomUUID(),
        role: 'editor',
      },
    })
    users.push(editor)
    const access = { user: editor, overrideAccess: false }
    const draft = { ...access, draft: true as const }
    const makeNews = async () =>
      remember(
        'news',
        await db.create({
          collection: 'news',
          ...draft,
          data: { title, body: 'Анонс', _status: 'draft' },
        }),
      )
    const news = await Promise.all([makeNews(), makeNews()])
    expect(news.map((row) => row.slug).sort()).toEqual([slug, slug + '-2'])
    expect(news[0].publishedAt).toBeTruthy()
    const edited = await db.update({
      collection: 'news',
      ...draft,
      id: news[0].id,
      data: { title: 'Изменённый заголовок', slug: 'editor-' + token },
    })
    expect(edited.slug).toBe(news[0].slug)

    const course = remember(
      'courses',
      await db.create({
        collection: 'courses',
        ...access,
        data: { title, body: 'Анонс', slug: 'editor-' + token, _status: 'published' },
      }),
    )
    expect(course.slug).toBe(slug)
    const page = remember(
      'pages',
      await db.create({ collection: 'pages', ...draft, data: { title } }),
    )
    const person = remember(
      'people',
      await db.create({ collection: 'people', ...draft, data: { name: title } }),
    )
    const album = remember(
      'albums',
      await db.create({ collection: 'albums', ...draft, data: { title } }),
    )
    expect([page.slug, person.slug, album.slug]).toEqual([slug, slug, slug])
    expect(album.year).toBe(new Date().getFullYear())

    const manual = remember(
      'courses',
      await db.create({
        collection: 'courses',
        user: admin,
        overrideAccess: false,
        data: { title, body: 'Анонс', slug: 'manual-' + token, _status: 'published' },
      }),
    )
    expect(manual.slug).toBe('manual-' + token)
    await expect(
      db.update({
        collection: 'courses',
        id: manual.id,
        user: admin,
        overrideAccess: false,
        data: { slug: 'renamed-' + token },
      }),
    ).rejects.toThrow('Адрес опубликованного материала закреплён')
    const imported = remember(
      'people',
      await db.create({
        collection: 'people',
        data: { name: title, slug: 'legacy-' + token, importKey: token },
      }),
    )
    expect(imported.slug).toBe('legacy-' + token)
    const profileWithoutAddress = remember(
      'people',
      await db.create({
        collection: 'people',
        data: { name: title, importKey: 'profile-' + token },
      }),
    )
    expect(profileWithoutAddress.slug).toBeFalsy()
    const renamed = await db.update({
      collection: 'people',
      ...access,
      id: profileWithoutAddress.id,
      data: { name: 'Новое имя' },
    })
    expect(renamed.slug).toBeFalsy()
  } finally {
    for (const row of records.reverse()) await db.delete(row)
    for (const user of users.reverse()) await removeTestAccount(db, user)
    await db.destroy()
  }
}, 30000)
