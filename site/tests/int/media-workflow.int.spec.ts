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

// Exercise the real Payload multipart parser and field access without a Next server.
async function upload(name: string, fields?: Partial<Media>) {
  const image = await sharp({ create: { width: 90, height: 60, channels: 3, background: '#578' } })
    .png()
    .toBuffer()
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

it('accepts a file alone, allows a caption and keeps the original private until approval', async () => {
  const first = await upload('игры-на-поляне.png')
  expect(first).toMatchObject({ alt: 'Игры на поляне', approved: false })
  const other = await upload('DSC_01892.png', { alt: '  Дети запускают змея  ' })
  expect(other.alt).toBe('Дети запускают змея')
  const stored = await db.findByID({ collection: 'media', id: first.id })
  expect(stored).toMatchObject({ kind: 'photo', source: 'Медиатека лагеря «Водолей»' })
  const visible = await db.count({
    collection: 'media',
    overrideAccess: false,
    where: { id: { in: [first.id, other.id] } },
  })
  expect(visible.totalDocs).toBe(0)
})

it('protects review decisions and requires a reason for photos even on partial changes', async () => {
  const attempted = {
    kind: 'illustration',
    approved: true,
    approvalBasis: 'Решение редактора',
  } as const
  const { id } = await upload('IMG_4481.png', attempted)
  const record = { collection: 'media', id, overrideAccess: false } as const
  await db.update({ ...record, user: editor, data: attempted })
  const stored = await db.findByID({ ...record, user: administrator })
  expect(stored).toMatchObject({ kind: 'photo', approved: false })
  expect(stored.approvalBasis).toBeFalsy()
  const approve = (data: Partial<Media>) => db.update({ ...record, user: administrator, data })
  await expect(approve({ approved: true, approvalBasis: ' ' })).rejects.toMatchObject({
    status: 400,
  })
  await approve({ approved: true, approvalBasis: 'Согласие на публикацию' })
  await expect(approve({ approvalBasis: null })).rejects.toMatchObject({ status: 400 })
  await db.update({
    ...record,
    user: editor,
    data: { alt: 'Квест у озера', approved: false, approvalBasis: 'Другое' },
  })
  const guest = await db.findByID(record)
  expect(guest).toMatchObject({ alt: 'Квест у озера', approved: true })
  expect(guest.approvalBasis).toBeUndefined()
  expect((await db.findByID({ ...record, user: editor })).approvalBasis).toBeUndefined()
  expect((await db.findByID({ ...record, user: administrator })).approvalBasis).toBe(
    'Согласие на публикацию',
  )
  await approve({ approved: false })
  await expect(db.findByID(record)).rejects.toThrow()
})

it('keeps approval of an attached image separate from approval of the review', async () => {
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
    expect(await visible('media', id)).toBe(0)
    await db.update({
      ...access,
      collection: 'media',
      id,
      data: { approved: true, approvalBasis: 'Согласие на публикацию' },
    })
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
