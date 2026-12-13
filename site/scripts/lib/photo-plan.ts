import { createHash } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { readArchive, type Entry } from './archive-input'
import { digest } from './import-state'

type Asset = {
  id: string
  group: string
  file: string
  bytes: number
  status: string
  sha256: string
  mime: string
}
type Position = { albumKey: string; asset: string; sortOrder: number }

export type Photo = {
  filename: string
  alt: string
  source: Asset
  aliases: Asset[]
}
const formats = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

async function lines<T>(file: string): Promise<T[]> {
  return (await readFile(file, 'utf8'))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((s) => JSON.parse(s))
}

export function planPhotos(albums: Entry[], items: Position[], assets: Asset[], only?: number) {
  const sources = new Map(assets.map((a) => [a.id, a]))
  const found = new Set(albums.map((a) => a.importKey))
  if (
    sources.size !== assets.length ||
    found.size !== albums.length ||
    items.some((i) => !found.has(i.albumKey))
  )
    throw Error('Повтор идентификатора или неизвестный альбом.')
  const unique = new Map<string, Photo>()
  function add(id: string, group: 'photos' | 'covers', label: string, name: string) {
    const a = sources.get(id)
    if (
      !a ||
      a.status !== 'verified' ||
      a.group !== group ||
      !/^[a-z0-9_-]+$/i.test(a.id) ||
      !/^[a-f0-9]{64}$/.test(a.sha256) ||
      !formats.has(a.mime) ||
      !Number.isSafeInteger(a.bytes) ||
      a.bytes <= 0 ||
      !a.file.startsWith('media/' + group + '/') ||
      !/^media\/(photos|covers)\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(a.file)
    )
      throw Error('Не проверен файл ' + id)
    let photo = unique.get(a.sha256)
    if (!photo) {
      photo = {
        source: a,
        filename: 'vdc-' + name + '-' + a.sha256 + '.' + formats.get(a.mime),
        alt: label,
        aliases: [],
      }
      unique.set(a.sha256, photo)
    }
    if (!photo.aliases.some((v) => v.id === id)) photo.aliases.push(a)
    return photo
  }
  // Build names from the full plan even for a single-album run.
  const groups = albums.map((al) => {
    const rows = items
      .filter((i) => i.albumKey === al.importKey)
      .sort((a, b) => a.sortOrder - b.sortOrder)
    if (
      !al.fooId ||
      al.importKey !== 'legacy:album:' + al.fooId ||
      !al.coverAsset ||
      !rows.length ||
      rows.length !== al.count ||
      rows.some((r, i) => r.sortOrder !== i + 1)
    )
      throw Error('Неполный альбом или нарушена нумерация ' + al.importKey)
    const prefix = al.year + '-' + al.fooId + '-'
    const cover = add(al.coverAsset, 'covers', al.title + ' · обложка', prefix + 'cover')
    const frames = new Map<Photo, number>()
    const positions = rows.map((r) => {
      const photo = add(
        r.asset,
        'photos',
        al.title + ' · фото ' + r.sortOrder,
        prefix + String(r.sortOrder).padStart(3, '0'),
      )
      if (!frames.has(photo)) frames.set(photo, frames.size + 1)
      return { ...r, position: frames.get(photo)!, photo }
    })
    return {
      key: al.fooId === 14043 ? 'vodoleycamp:album:hogwarts-2024' : al.importKey,
      title: al.title,
      year: Number(al.year),
      fooId: al.fooId,
      cover,
      frames: [...frames.keys()],
      positions,
    }
  })
  for (const a of assets) {
    if (a.group === 'photos') add(a.id, 'photos', 'Фотоархив «Водолей» · ' + a.id, 'photo-' + a.id)
  }
  const selected = groups.filter((g) => only === undefined || g.fooId === only)
  if (!selected.length) throw Error('Альбом не найден.')
  const photos =
    only === undefined
      ? [...unique.values()]
      : [...new Set(selected.flatMap((g) => [g.cover, ...g.frames]))]
  return { groups: selected, photos }
}

export type PhotoPlan = ReturnType<typeof planPhotos>

export async function readPhotoPlan(root: string, only?: number) {
  const { albums } = await readArchive(root)
  const data = path.join(root, 'data')
  const sources = await lines<Asset>(path.join(data, 'assets.jsonl'))
  const raw = await lines<Position & { importKey: string; importDigest: string; _status: string }>(
    path.join(data, 'drafts', 'album-items.jsonl'),
  )
  const coverage = JSON.parse(await readFile(path.join(root, 'reports', 'coverage.json'), 'utf8'))
  if (
    sources.filter((s) => s.group === 'photos').length !== coverage.counts.photos.expected ||
    raw.length !== coverage.drafts['album-items']
  )
    throw Error('Неполный список фотографий.')
  const seen = new Set<string>()
  const rows = raw.map(({ importKey, importDigest, _status, ...r }) => {
    if (!importKey || seen.has(importKey) || _status !== 'draft' || digest(r) !== importDigest)
      throw Error('Проверьте позицию ' + importKey)
    seen.add(importKey)
    return r
  })
  return planPhotos(albums, rows, sources, only)
}

export async function verifiedFile(root: string, asset: Asset) {
  const file = await realpath(path.join(root, asset.file))
  if (path.relative(root, file).split(path.sep).join('/') !== asset.file)
    throw Error('Подмена пути ' + asset.id)
  const bytes = await readFile(file)
  if (
    bytes.length !== asset.bytes ||
    createHash('sha256').update(bytes).digest('hex') !== asset.sha256
  )
    throw Error('Контрольная сумма не совпадает ' + asset.id)
  return bytes
}

// Wait for already started writes before closing Payload on error.
export async function each<T>(items: T[], concurrency: number, task: (item: T) => Promise<void>) {
  let index = 0
  let failed: unknown
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (!failed && index < items.length) {
        try {
          await task(items[index++])
        } catch (err) {
          failed = err
        }
      }
    }),
  )
  if (failed) throw failed
}
