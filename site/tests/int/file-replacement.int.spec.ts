import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import sharp from 'sharp'
import { albumItems } from '@/lib/content/photos'

let db: Payload
const slug = 'replace-' + randomUUID()

beforeAll(async () => {
  db = await getPayload({ config })
})
afterAll(async () => {
  await db.destroy()
})

async function digest(directory: string, names: (string | null | undefined)[]) {
  return Promise.all(
    names.map(async (name) => {
      if (!name) throw new Error('Expected file not generated')
      const bytes = await readFile(path.join(process.env.LOCAL_STORAGE_ROOT!, directory, name))
      return createHash('sha256').update(bytes).digest('hex')
    }),
  )
}

async function png(background: string) {
  const data = await sharp({ create: { width: 1700, height: 900, channels: 3, background } })
    .png()
    .toBuffer()
  return { data, name: slug + '.png', size: data.length, mimetype: 'image/png' }
}

it('removes private camera metadata from the full-size JPEG and all generated sizes', async () => {
  const marker = 'private-test-author'
  const data = await sharp({
    create: { width: 1900, height: 1700, channels: 3, background: '#efefef' },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: marker } })
    .withMetadata({ orientation: 6 })
    .toBuffer()
  expect((await sharp(data).metadata()).exif?.includes(marker)).toBe(true)
  expect((await sharp(data).metadata()).orientation).toBe(6)
  const photo = await db.create({
    collection: 'media',
    data: { alt: 'Кадр', kind: 'photo', source: slug, approvalBasis: 'Тест', approved: true },
    file: { data, name: slug + '.jpg', size: data.length, mimetype: 'image/jpeg' },
  })
  try {
    for (const name of [
      photo.filename,
      photo.sizes?.thumbnail?.filename,
      photo.sizes?.card?.filename,
      photo.sizes?.large?.filename,
    ]) {
      if (!name) throw new Error('Expected file not generated')
      const meta = await sharp(path.join(process.env.LOCAL_STORAGE_ROOT!, 'media', name)).metadata()
      expect(meta.exif).toBeUndefined()
      expect(meta.width).toBeLessThan(meta.height!)
    }
  } finally {
    await db.delete({ collection: 'media', id: photo.id })
  }
})

it('keeps all image bytes and approval intact, then switches a gallery to a separately approved file', async () => {
  const data = { alt: 'Первый снимок', kind: 'illustration' as const, source: slug }
  const original = await db.create({
    collection: 'media',
    data: { ...data, approved: true },
    file: await png('#018475'),
  })
  const file = await png('#fff444')
  const hashes = () =>
    digest('media', [
      original.filename,
      original.sizes?.thumbnail?.filename,
      original.sizes?.card?.filename,
      original.sizes?.large?.filename,
    ])
  const before = await hashes()
  const album = await db.create({
    collection: 'albums',
    data: {
      title: 'Проверка',
      slug,
      general: true,
      year: 2024,
      _status: 'published',
      photos: [{ file: original.id }],
    },
  })
  const replacementIDs: number[] = []
  try {
    await expect(
      db.update({
        collection: 'media',
        id: original.id,
        data: { alt: '' },
        file,
      }),
    ).rejects.toThrow(/новую запись/)
    await expect(
      db.update({
        collection: 'media',
        where: { id: { equals: original.id } },
        data: { alt: 'Замена' },
        file,
      }),
    ).rejects.toThrow(/новую запись/)
    await expect(
      db.update({
        collection: 'media',
        id: original.id,
        data: { alt: 'Обрезка' },
        req: { query: { uploadEdits: { widthInPixels: 100 } } },
      }),
    ).rejects.toThrow(/новую запись/)
    await expect(
      db.create({
        collection: 'media',
        data,
        file,
        overwriteExistingFiles: true,
      }),
    ).rejects.toThrow(/новую запись/)
    const focus = { focalX: original.focalX, focalY: original.focalY }
    await expect(
      db.update({
        collection: 'media',
        id: original.id,
        data: focus,
        req: { query: { uploadEdits: { focalPoint: { x: 7, y: 8 } } } },
      }),
    ).rejects.toThrow(/новую запись/)
    const meta = await db.update({
      collection: 'media',
      id: original.id,
      data: { ...focus, alt: 'Уточнённая подпись' },
      req: { query: { uploadEdits: { focalPoint: { x: focus.focalX, y: focus.focalY } } } },
    })
    expect(meta.approved).toBe(true)
    expect(meta.filename).toBe(original.filename)
    expect(await hashes()).toEqual(before)

    const replacement = await db.create({ collection: 'media', data, file })
    replacementIDs.push(replacement.id)
    expect(replacement.approved).toBe(false)
    expect(replacement.filename).not.toBe(original.filename)
    await db.update({ collection: 'media', id: replacement.id, data: { approved: true } })
    await db.update({
      collection: 'albums',
      id: album.id,
      data: { photos: [{ file: replacement.id }], _status: 'published' },
    })
    await db.update({ collection: 'media', id: original.id, data: { approved: false } })
    const gallery = await albumItems(album.id)
    expect(gallery.docs).toHaveLength(1)
    expect(gallery.docs[0].file).toMatchObject({ id: replacement.id })
    expect(await hashes()).toEqual(before)
  } finally {
    await db.delete({ collection: 'albums', id: album.id })
    for (const id of [original.id, ...replacementIDs]) await db.delete({ collection: 'media', id })
  }
}, 30000)

it('keeps the approved document after a rejected replacement and allows withdrawal', async () => {
  const data = await readFile(new URL('../http/blank.pdf', import.meta.url))
  const file = { data, size: data.length, name: slug + '.pdf', mimetype: 'application/pdf' }
  const doc = await db.create({
    collection: 'documents',
    data: { title: 'Документ', approved: true },
    file,
  })
  const hashes = () => digest('uploads/documents', [doc.filename])
  const before = await hashes()
  try {
    await expect(
      db.update({
        collection: 'documents',
        id: doc.id,
        data: { title: '' },
        file: { ...file, name: slug + '-other.pdf' },
      }),
    ).rejects.toThrow(/новую запись/)
    expect(await db.findByID({ collection: 'documents', id: doc.id })).toMatchObject({
      filename: doc.filename,
      approved: true,
      title: 'Документ',
    })
    const withdrawn = await db.update({
      collection: 'documents',
      id: doc.id,
      data: { approved: false },
    })
    expect(withdrawn.approved).toBe(false)
    expect(await hashes()).toEqual(before)
  } finally {
    await db.delete({ collection: 'documents', id: doc.id })
  }
})
