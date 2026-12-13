import type { Payload } from 'payload'
import type { Album, Media } from '../../src/payload-types'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { each, verifiedFile, type PhotoPlan, type Photo } from './photo-plan'

type Group = PhotoPlan['groups'][number]
const idOf = (v?: number | { id: number } | null) => (typeof v === 'number' ? v : v?.id)
const source = 'Фотоархив лагеря «Водолей» · vodoleycamp.ru'

export function albumState(doc: Album, group: Group, ids: Map<Photo, number>) {
  if (
    doc._status !== 'draft' ||
    doc.importKey !== group.key ||
    doc.year !== group.year ||
    doc.title !== group.title
  )
    return 'conflict'
  if (!doc.cover && !doc.photos?.length) return 'empty'
  const cover = ids.get(group.cover)
  if (
    cover &&
    idOf(doc.cover) === cover &&
    doc.photos?.length === group.frames.length &&
    doc.photos.every((frame, i) => idOf(frame.file) === ids.get(group.frames[i]))
  )
    return 'same'
  return 'conflict'
}

async function currentAlbum(db: Payload, group: Group) {
  const result = await db.find({
    collection: 'albums',
    draft: true,
    depth: 0,
    limit: 2,
    overrideAccess: true,
    where: { importKey: { equals: group.key } },
  })
  if (result.totalDocs !== 1) throw Error('Нужен черновик из import:archive ' + group.key)
  return result.docs[0]
}

async function checkMedia(dir: string, media: Media, photo: Photo) {
  if (
    media.filename !== photo.filename ||
    media.approved !== false ||
    media.kind !== 'photo' ||
    media.source !== source ||
    media.mimeType !== photo.source.mime
  )
    throw Error('Проверьте допуск и источник записи ' + media.id)
  for (const f of [media, media.sizes?.thumbnail, media.sizes?.card, media.sizes?.large]) {
    if (!f?.filename) {
      // Payload can omit larger variants when the original is smaller.
      continue
    }
    if (
      path.basename(f.filename) !== f.filename ||
      (await stat(path.join(dir, f.filename))).size !== f.filesize
    )
      throw Error('Проверьте файл ' + f.filename)
  }
}

export async function stagePhotos(
  db: Payload,
  root: string,
  storage: string,
  plan: PhotoPlan,
  apply: boolean,
) {
  const dir = path.join(storage, 'media')
  const disk = new Set(
    await readdir(dir).catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') return []
      throw err
    }),
  )
  const ids = new Map<Photo, number>()
  const existing = new Map<string, Media>()
  const expected = new Set(plan.photos.map((p) => p.filename))
  let page = 1
  for (;;) {
    const result = await db.find({ collection: 'media', depth: 0, sort: 'id', page, limit: 200 })
    for (const row of result.docs) {
      if (row.filename && expected.has(row.filename)) existing.set(row.filename, row)
    }
    if (!result.nextPage) break
    page = result.nextPage
  }
  await each(plan.photos, 4, async (photo) => {
    const found = existing.get(photo.filename)
    if (found) {
      await checkMedia(dir, found, photo)
      ids.set(photo, found.id)
    } else if (!apply) throw Error('Не загружено ' + photo.filename)
    else if (disk.has(photo.filename)) throw Error('Файл без записи в CMS ' + photo.filename)
  })
  const pending = new Map<Group, Album>()
  const albums = new Map<Group, number>()
  for (const group of plan.groups) {
    const album = await currentAlbum(db, group)
    albums.set(group, album.id)
    const state = albumState(album, group, ids)
    if (state === 'same') continue
    if (!apply || state !== 'empty') throw Error('Проверьте состав альбома ' + group.key)
    const versions = await db.countVersions({
      collection: 'albums',
      where: { parent: { equals: album.id } },
    })
    if (versions.totalDocs !== 1) throw Error('Альбом редактировался ' + group.key)
    pending.set(group, album)
  }

  const reused = ids.size
  console.log('Загружено ранее:', reused, 'Осталось:', plan.photos.length - reused)
  const missing = plan.photos.filter((p) => !ids.has(p))
  await each(missing, 3, async (photo) => {
    const data = await verifiedFile(root, photo.source)
    const media = await db.create({
      collection: 'media',
      depth: 0,
      data: { alt: photo.alt, kind: 'photo', source, approved: false },
      file: { data, name: photo.filename, size: data.length, mimetype: photo.source.mime },
    })
    await checkMedia(dir, media, photo)
    ids.set(photo, media.id)
    if (ids.size % 100 === 0 || ids.size === plan.photos.length)
      console.log(new Date().toISOString(), ids.size, '/', plan.photos.length)
  })

  for (const [group, original] of pending) {
    const latest = await currentAlbum(db, group)
    if (
      latest.id !== original.id ||
      latest.updatedAt !== original.updatedAt ||
      albumState(latest, group, ids) !== 'empty'
    )
      throw Error('Альбом изменён во время переноса ' + group.key)
    await db.update({
      collection: 'albums',
      id: latest.id,
      draft: true,
      depth: 0,
      data: {
        _status: 'draft',
        cover: ids.get(group.cover),
        photos: group.frames.map((photo) => ({ file: ids.get(photo)! })),
      },
    })
    if (albumState(await currentAlbum(db, group), group, ids) !== 'same')
      throw Error('Не совпал состав альбома ' + group.key)
  }
  console.log({
    created: missing.length,
    reused,
    albumsUpdated: pending.size,
    albumsChecked: albums.size,
  })
  return {
    photos: plan.photos.map((p) => ({
      id: ids.get(p),
      filename: p.filename,
      alt: p.alt,
      sha256: p.source.sha256,
      assets: p.aliases.map((a) => a.id),
    })),
    albums: plan.groups.map((g) => ({
      id: albums.get(g),
      key: g.key,
      title: g.title,
      fooId: g.fooId,
      cover: ids.get(g.cover),
      frames: g.positions.map(({ asset, sortOrder, position, photo }) => ({
        asset,
        sortOrder,
        position,
        id: ids.get(photo),
      })),
    })),
  }
}
