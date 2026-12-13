import { randomUUID } from 'node:crypto'
import { afterAll, expect, it } from 'vitest'
import { getPayload } from 'payload'
import config from '@payload-config'
import sharp from 'sharp'
import { albumItems, albumsWithPhotos, listAlbums } from '@/lib/content/photos'
import { publicRead } from '@/lib/content/catalog'

afterAll(async () => {
  const db = await getPayload({ config })
  await db.destroy()
})

it.each([35, 100, 151])(
  'paginates %i photos and publishes the complete order as a single revision',
  async (size) => {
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
      for (let i = 0; i < size; i++) {
        const item = await db.create({
          collection: 'media',
          data: { alt: 'Тест ' + i, source: slug, kind: 'illustration', approved: true },
          file: {
            data: png,
            mimetype: 'image/png',
            name: slug + '-' + i + '.png',
            size: png.length,
          },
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
      const initial = await db.findVersions({
        collection: 'albums',
        where: { parent: { equals: album.id } },
        limit: 1,
        depth: 0,
      })
      const lastPage = Math.ceil(size / 24)
      const visibleAlbums = async () =>
        (await listAlbums({ and: [{ slug: { equals: slug } }, await albumsWithPhotos()] })).docs
      expect(await visibleAlbums()).toHaveLength(1)
      expect((await albumItems(album.id)).totalDocs).toBe(size)
      expect((await albumItems(album.id, lastPage)).docs.map((i) => i.caption)).toEqual(
        photos.slice((lastPage - 1) * 24).map((i) => i.caption),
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
        (await db.findByID({ collection: 'albums', id: album.id, draft: true, depth: 0 }))
          .photos?.[0].caption,
      ).toBe('Фото ' + (size - 1))
      expect((await albumItems(album.id)).docs[0].caption).toBe('Фото 0')
      await db.update({
        collection: 'albums',
        id: album.id,
        data: { photos: reversed, _status: 'published' },
      })
      expect((await albumItems(album.id)).docs[0].caption).toBe('Фото ' + (size - 1))
      await db.update({ collection: 'media', id: ids[size - 1], data: { approved: false } })
      const visible = await albumItems(album.id)
      expect(visible.totalDocs).toBe(size - 1)
      expect(visible.docs[0].caption).toBe('Фото ' + (size - 2))
      await db.restoreVersion({ collection: 'albums', id: initial.docs[0].id })
      const restored = await albumItems(album.id)
      expect(restored.docs[0].caption).toBe('Фото 0')
      expect(restored.totalDocs).toBe(size - 1)
      await db.update({
        collection: 'albums',
        id: album.id,
        data: { photos: [photos[size - 1]], _status: 'published' },
      })
      expect(await visibleAlbums()).toHaveLength(0)
      await db.update({ collection: 'media', id: ids[size - 1], data: { approved: true } })
      expect(await visibleAlbums()).toHaveLength(1)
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
    }
  },
  180000,
)
