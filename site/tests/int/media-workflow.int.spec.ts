import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import config from '@payload-config'
import type { Media, User } from '@/payload-types'
import { photoDescription } from '@/collections/Media'
import { removeTestAccount } from './admin-fixture'

let db: Payload
let administrator: User
let editor: User
let token: string
const files: number[] = []

beforeAll(async () => {
  db = await getPayload({ config })
  const password = randomUUID()
  const account = (role: User['role']) =>
    db.create({
      collection: 'users',
      data: { role, password, email: 'test-' + randomUUID() + '@example.invalid' },
    })
  administrator = await account('admin')
  editor = await account('editor')
  const login = await db.login({ collection: 'users', data: { email: editor.email, password } })
  if (!login.token || editor.role !== 'editor') throw Error('Нужна учётная запись редактора.')
  token = login.token
})
afterEach(async () => {
  for (const id of files.splice(0)) await db.delete({ collection: 'media', id })
})
afterAll(async () => {
  for (const user of [editor, administrator]) if (user) await removeTestAccount(db, user)
  await db?.destroy()
})

function png() {
  return sharp({ create: { width: 480, height: 320, channels: 3, background: '#578' } })
    .png()
    .toBuffer()
}

// Exercise the real Payload multipart parser and field access without a Next server.
async function upload(name: string, fields?: Partial<Media>) {
  const image = await png()
  const body = new FormData()
  body.set('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), name)
  if (fields) body.set('_payload', JSON.stringify(fields))
  const request = new Request(new URL('/api/media', db.config.serverURL), {
    method: 'POST',
    headers: { Authorization: 'JWT ' + token },
    body,
  })
  const response = await handleEndpoints({ config, request })
  const { doc } = await response.json()
  expect(response.status).toBe(201)
  files.push(doc.id)
  return doc as Media
}

async function archivePhoto() {
  const data = await png()
  const photo = await db.create({
    collection: 'media',
    file: { name: randomUUID() + '.png', data, size: data.length, mimetype: 'image/png' },
    data: {
      alt: 'Архивный снимок',
      kind: 'photo',
      source: 'Фотоархив лагеря «Водолей» · vodoleycamp.ru',
      approved: false,
      approvalBasis: 'Архивная заметка',
    },
  })
  files.push(photo.id)
  return photo
}

async function checkPublicFiles(photo: Media, visible: boolean) {
  for (const name of [photo.filename, photo.sizes?.thumbnail?.filename]) {
    if (!name) throw Error('Не создан файл изображения.')
    const request = new Request(new URL('/api/media/file/' + name, db.config.serverURL))
    const response = await handleEndpoints({ config, request })
    await response.arrayBuffer()
    if (visible) {
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toMatch(/no-store/)
    } else expect([403, 404]).toContain(response.status)
  }
}

it('derives descriptions from meaningful words without paths, camera IDs or hashes', () => {
  expect(photoDescription('C:\\Private\\летний-костёр_у_реки.jpg')).toBe('Летний костёр у реки')
  expect(photoDescription('/tmp/Квест-' + 'abcdef12'.repeat(8) + '-800x600.jpg')).toBe('Квест')
  for (const filename of [
    'IMG_20261220_135511.png',
    'vdc-2025-' + randomUUID() + '.webp',
    randomUUID() + '.png',
    '0001.jpg',
  ])
    expect(photoDescription(filename)).toBe('Фото лагеря «Водолей»')
})

it('makes editor uploads available immediately, with or without a caption', async () => {
  const first = await upload('игры-на-поляне.png')
  expect(first).toMatchObject({ alt: 'Игры на поляне', approved: true })
  const other = await upload('DSC_01892.png', { alt: '  Дети запускают змея  ' })
  expect(other.alt).toBe('Дети запускают змея')
  const stored = await db.findByID({ collection: 'media', id: first.id })
  expect(stored).toMatchObject({ kind: 'photo', source: 'Медиатека лагеря «Водолей»' })
  const visible = await db.count({
    collection: 'media',
    overrideAccess: false,
    where: { id: { in: [first.id, other.id] } },
  })
  expect(visible.totalDocs).toBe(2)
})

it('ignores client overrides of photo visibility and protects historical notes', async () => {
  const attempted = {
    kind: 'illustration',
    approved: false,
    approvalBasis: 'Решение редактора',
  } as const
  const { id } = await upload('IMG_4481.png', attempted)
  const record = { collection: 'media', id, overrideAccess: false } as const
  await db.update({ ...record, user: editor, data: attempted })
  const stored = await db.findByID({ collection: 'media', id })
  expect(stored).toMatchObject({ kind: 'photo', approved: true })
  expect(stored.approvalBasis).toBeFalsy()
  const guest = await db.findByID(record)
  expect(guest.approved).toBeUndefined()
  expect(guest.approvalBasis).toBeUndefined()

  const archived = await archivePhoto()
  for (const user of [editor, administrator]) {
    const edited = await db.update({
      collection: 'media',
      id: archived.id,
      overrideAccess: false,
      user,
      data: { alt: 'Квест у озера', approved: true, approvalBasis: 'Другое' },
    })
    expect(edited).toMatchObject({ alt: 'Квест у озера', approved: false })
    expect(edited.approvalBasis).toBeUndefined()
    expect((await db.findByID({ ...record, id: archived.id, user })).approvalBasis).toBeUndefined()
  }
  const unchanged = await db.findByID({ collection: 'media', id: archived.id })
  expect(unchanged).toMatchObject({ approved: false, approvalBasis: 'Архивная заметка' })
  await expect(db.findByID({ ...record, id: archived.id })).rejects.toThrow()
})

it('keeps archive classification and edits to draft news private until publication', async () => {
  const first = await archivePhoto()
  const second = await archivePhoto()
  const staff = { user: editor, overrideAccess: false }
  await db.update({
    ...staff,
    collection: 'media',
    id: first.id,
    data: { photoYear: 2020, photoSeason: 'summer' },
  })
  await checkPublicFiles(first, false)
  const item = await db.create({
    ...staff,
    collection: 'news',
    data: {
      title: 'Вечер у костра',
      slug: 'news-' + randomUUID(),
      publishedAt: new Date().toISOString(),
      body: 'Летняя смена',
      _status: 'published',
      images: [first.id],
    },
  })
  try {
    await checkPublicFiles(first, true)
    const guest = await db.findByID({ collection: 'media', id: first.id, overrideAccess: false })
    expect(guest.photoYear).toBeUndefined()
    expect(guest.photoSeason).toBeUndefined()
    await db.update({
      ...staff,
      collection: 'news',
      id: item.id,
      draft: true,
      data: { _status: 'draft', images: [second.id] },
    })
    await checkPublicFiles(second, false)
    await db.update({
      ...staff,
      collection: 'news',
      id: item.id,
      data: { _status: 'published', images: [second.id] },
    })
    await checkPublicFiles(second, true)
  } finally {
    await db.delete({ collection: 'news', id: item.id })
  }
})

it('opens only the selected archive photo when an editor publishes an album', async () => {
  const selected = await archivePhoto()
  const other = await archivePhoto()
  const access = { user: editor, overrideAccess: false }
  const album = await db.create({
    ...access,
    collection: 'albums',
    draft: true,
    data: {
      title: 'Архивная смена',
      general: true,
      year: 2024,
      photos: [{ file: selected.id }],
      _status: 'draft',
    },
  })
  try {
    await checkPublicFiles(selected, false)
    await db.update({
      ...access,
      collection: 'albums',
      id: album.id,
      data: { photos: [{ file: selected.id }], _status: 'published' },
    })
    await checkPublicFiles(selected, true)
    await checkPublicFiles(other, false)
    const guest = await db.findByID({ collection: 'media', id: selected.id, overrideAccess: false })
    expect(guest.approvalBasis).toBeUndefined()
    await db.update({ collection: 'media', id: selected.id, data: { approved: false } })
    await checkPublicFiles(selected, false)
  } finally {
    await db.delete({ collection: 'albums', id: album.id })
  }
})

it('still requires review approval after an editor changes its text', async () => {
  const { id } = await upload('игры.png')
  const access = { user: administrator, overrideAccess: false }
  const review = await db.create({
    ...access,
    collection: 'reviews',
    data: {
      title: 'Отзыв',
      body: 'Спасибо за игру!',
      images: [id],
      _status: 'published',
      approved: true,
    },
  })
  const visible = async (collection: 'media' | 'reviews', id: number) =>
    (await db.count({ collection, overrideAccess: false, where: { id: { equals: id } } })).totalDocs
  try {
    expect(await visible('reviews', review.id)).toBe(1)
    expect(await visible('media', id)).toBe(1)
    await db.update({
      user: editor,
      overrideAccess: false,
      collection: 'reviews',
      id: review.id,
      data: { body: 'Спасибо за игры!', approved: true },
    })
    expect(await visible('reviews', review.id)).toBe(0)
    expect(await visible('media', id)).toBe(1)
  } finally {
    await db.delete({ collection: 'reviews', id: review.id })
  }
})
