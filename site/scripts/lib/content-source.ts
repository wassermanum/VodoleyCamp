import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { digest } from './import-state'
import { readArchive } from './archive-input'
import { each, verifiedFile } from './photo-plan'

export type FileRow = {
  id: string
  group: string
  file: string
  status: string
  bytes: number
  sha256: string
  mime: string
  url: string
}
export type Block = { section: number; text: string; type: string }
export type OldPage = {
  path: string
  kind: string
  title: string
  text: string
  blocks: Block[]
  assets: string[]
}
type Placement = {
  page: string
  role: string
  body?: boolean
  asset: string
  alt?: string
  url: string
}
type Link = { path: string; label: string; href: string }
type Imported = { importKey: string; importDigest: string; _status: string }
type Video = Imported & {
  asset: string
  title: string
  url: string
  sortOrder: number
  pages: string[]
}
type Document = Imported & { asset: string; text: string; pages: string[] }

export async function readContent(root: string) {
  const archive = await readArchive(root)
  const text = (f: string) => readFile(path.join(root, f), 'utf8')
  async function rows<T>(f: string): Promise<T[]> {
    return (await text('data/' + f + '.jsonl'))
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  }
  const coverage = JSON.parse(await text('reports/coverage.json'))
  async function extra<T extends Imported>(file: string) {
    const data = await rows<T>('drafts/' + file)
    if (data.length !== coverage.drafts[file]) throw Error('Неполный раздел ' + file)
    for (const { importKey, importDigest, _status, ...fields } of data) {
      if (!importKey || _status !== 'draft' || digest(fields) !== importDigest)
        throw Error('Проверьте запись ' + importKey)
    }
    return data
  }
  const videos = await extra<Video>('videos')
  const documents = await extra<Document>('documents')
  const home = await extra<Imported & { body: string }>('homepage')
  const contacts = await extra<Imported & { body: string }>('site-settings')
  const shared = await rows<object>('shared')
  const navigation = JSON.parse(await text('data/navigation.json'))
  const pages = await rows<OldPage>('pages')
  const placements = await rows<Placement>('placements')
  const links = await rows<Link>('links')
  const files = await rows<FileRow>('assets')
  const inventory = JSON.parse(await text('source/inventory.json')).pages
  const byPath = new Map(pages.map((p) => [p.path, p]))
  if (
    !pages.length ||
    pages.length !== byPath.size ||
    pages.length !== Object.keys(inventory).length ||
    pages.some((p) => inventory[p.path]?.kind !== p.kind)
  )
    throw Error('Структура не совпадает с перечнем страниц')
  const assets = new Map(files.map((f) => [f.id, f]))
  if (
    !files.length ||
    assets.size !== files.length ||
    placements.some((p) => p.asset && !assets.has(p.asset))
  )
    throw Error('Нарушена привязка файлов')
  for (const group of ['photos', 'illustrations', 'video', 'design', 'documents', 'covers']) {
    if (files.filter((f) => f.group === group).length !== coverage.counts[group]?.expected)
      throw Error('Неполный раздел ' + group)
  }
  for (const v of videos) {
    const u = new URL(v.url)
    if (
      assets.get(v.asset)?.url !== v.url ||
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      !['rutube.ru', 'www.youtube.com', 'vk.com'].includes(u.hostname)
    )
      throw Error('Неизвестный видеоматериал ' + v.asset)
  }
  await each(files, 2, async (f) => {
    if (
      f.status !== 'verified' ||
      !/^media\/(photos|illustrations|covers|design|documents|video)\/[a-zA-Z0-9_-]+\.(?:mp4|docx|jpg|jpeg|png|webp|svg)$/.test(
        f.file,
      ) ||
      f.file.split('/')[1] !== f.group ||
      !/^[a-zA-Z0-9_-]+$/.test(f.id)
    )
      throw Error('Неверные данные файла ' + f.id)
    await verifiedFile(root, f)
  })
  return {
    root,
    archive,
    files,
    assets,
    placements,
    links,
    pages,
    byPath,
    videos,
    documents,
    home: home[0],
    contacts: contacts[0],
    shared,
    navigation,
  }
}
export type Content = Awaited<ReturnType<typeof readContent>>
