import { randomUUID } from 'node:crypto'
import { expect, it } from 'vitest'
import { getPayload } from 'payload'
import config from '@payload-config'
import sharp from 'sharp'
import { albumItems, listAlbums } from '@/lib/content/photos'
import { publicRead } from '@/lib/content/catalog'

it('paginates 100 photos and publishes the complete order as a single revision', async () => {
  const db = await getPayload({ config })
  const slug = 'album-test-' + randomUUID()
  const program = await db.create({
    collection: 'programs',
    data: {
      title: 'Проверка фотоархива',
      summary: 'Вымышленные материалы',
      slug,
      themeKey: 'default',
      _status: 'published',
    },
  })
  let albumID: number | undefined
  try {
    const png = await sharp({
      create: { width: 32, height: 24, channels: 3, background: '#efefef' },
    })
      .png()
      .toBuffer()
    const ids: number[] = []
    for (let i = 0; i < 100; i++) {
      const item = await db.create({
        collection: 'media',
        data: { alt: 'Тест ' + i, source: slug, kind: 'illustration', approved: true },
        file: { data: png, mimetype: 'image/png', name: slug + '-' + i + '.png', size: png.length },
      })
      ids.push(item.id)
    }
    const photos = ids.map((file, i) => ({ file, caption: 'Фото ' + i }))
    const album = await db.create({
      collection: 'albums',
      depth: 0,
      data: {
        title: 'Альбом для проверки',
        year: 2020,
        slug,
        program: program.id,
        photos,
        _status: 'published',
      },
    })
    albumID = album.id
    const initial = await db.findVersions({ collection: 'albums', where: { parent: { equals: album.id } }, limit: 1, depth: 0 })
    expect((await albumItems(album.id)).totalDocs).toBe(100)
    expect((await albumItems(album.id, 5)).docs.map((i) => i.caption)).toEqual(
      photos.slice(96).map((i) => i.caption),
    )
    expect(
      (await db.findByID({ collection: 'albums', id: album.id, ...publicRead })).photos ?? [],
    ).toHaveLength(0)
    const reversed = [...photos].reverse()
    await db.update({
      collection: 'albums',
      id: album.id,
      draft: true,
      data: { photos: reversed, _status: 'draft' },
    })
    expect(
      (await db.findByID({ collection: 'albums', id: album.id, draft: true, depth: 0 })).photos?.[0]
        .caption,
    ).toBe('Фото 99')
    expect((await albumItems(album.id)).docs[0].caption).toBe('Фото 0')
    await db.update({
      collection: 'albums',
      id: album.id,
      data: { photos: reversed, _status: 'published' },
    })
    expect((await albumItems(album.id)).docs[0].caption).toBe('Фото 99')
    await db.update({ collection: 'media', id: ids[99], data: { approved: false } })
    const visible = await albumItems(album.id)
    expect(visible.totalDocs).toBe(99)
    expect(visible.docs[0].caption).toBe('Фото 98')
    await db.restoreVersion({ collection: 'albums', id: initial.docs[0].id })
    const restored = await albumItems(album.id)
    expect(restored.docs[0].caption).toBe('Фото 0')
    expect(restored.totalDocs).toBe(99)
    await expect(
      db.update({ collection: 'albums', id: album.id, data: { photos: [photos[0], photos[0]] } }),
    ).rejects.toThrow()
    await db.update({ collection: 'programs', id: program.id, data: { _status: 'draft' } })
    expect((await listAlbums({ slug: { equals: slug } })).docs).toHaveLength(0)
    expect((await albumItems(album.id)).totalDocs).toBe(0)
  } finally {
    if (albumID) await db.delete({ collection: 'albums', id: albumID })
    await db.delete({ collection: 'media', where: { source: { equals: slug } } })
    await db.delete({ collection: 'programs', id: program.id })
    await db.destroy()
  }
}, 180000)
