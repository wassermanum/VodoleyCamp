import type { Payload } from 'payload'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { verifiedFile, each } from './photo-plan'
import type { Content, FileRow } from './content-source'

const documents: Record<string, string> = {
  'doc-pril-1': 'Заявка на программу · приложение № 1',
  'doc-pril-2': 'Соглашение о медицинском обслуживании · приложение № 2',
  'doc-soglasie': 'Согласие на обработку персональных данных',
  'doc-forma-zayavki': 'Заявка на игру «Наш богатырь»',
}
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const dirFor = { media: 'media', clips: 'uploads/clips', documents: 'uploads/documents' }
export async function transferFiles(db: Payload, c: Content, storage: string, apply: boolean) {
  const ids = new Map<string, number>()
  const known = new Map<string, number>()
  let created = 0
  const groups = ['media', 'clips', 'documents'] as const
  for (const collection of groups) {
    let page = 1
    for (;;) {
      const res = await db.find({ collection, page, depth: 0, limit: 250, sort: 'id' })
      for (const record of res.docs) {
        const match = record.filename?.match(/-([a-f0-9]{64})\.[a-z0-9]+$/)
        if (!match || !record.filename || !record.filename.startsWith('vdc-')) continue
        const key = collection + ':' + match[1]
        const file = path.join(storage, dirFor[collection], record.filename)
        if (
          record.approved ||
          known.has(key) ||
          (await stat(file)).size !== record.filesize ||
          (collection !== 'media' && hash(await readFile(file)) !== match[1])
        )
          throw Error('Проверьте запись ' + key)
        known.set(key, record.id)
      }
      if (!res.nextPage) break
      page = res.nextPage
    }
  }
  const unique = [...new Map(c.files.map((f) => [f.sha256, f])).values()]
  async function save(f: FileRow) {
    const collection =
      f.group === 'video' ? 'clips' : f.group === 'documents' ? 'documents' : 'media'
    const key = collection + ':' + f.sha256
    if (known.has(key)) return
    if (!apply || f.group === 'photos')
      throw Error('Отсутствует файл ' + f.id + ' · сначала выполните import:photos')
    const data = await verifiedFile(c.root, f)
    const name = 'vdc-' + f.id.toLowerCase() + '-' + f.sha256
    const upload = (mimetype: string, ext: string, buffer = data) => ({
      name: name + '.' + ext,
      data: buffer,
      size: buffer.length,
      mimetype,
    })
    let id: number
    if (collection === 'clips') {
      const video = c.videos.find((v) => v.asset === f.id)
      if (!video || data.toString('ascii', 4, 8) !== 'ftyp') throw Error('Проверьте видео ' + f.id)
      id = (
        await db.create({
          collection,
          depth: 0,
          data: { title: video.title, approved: false },
          file: upload('video/mp4', 'mp4'),
        })
      ).id
    } else if (collection === 'documents') {
      if (!documents[f.id] || data.readUInt32LE(0) !== 0x04034b50)
        throw Error('Проверьте документ ' + f.id)
      id = (
        await db.create({
          collection,
          depth: 0,
          data: { title: documents[f.id], approved: false },
          file: upload(
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'docx',
          ),
        })
      ).id
    } else {
      const svg = f.mime === 'image/svg+xml'
      const photo = svg ? await sharp(data).png().toBuffer() : data
      const type = svg ? 'image/png' : f.mime
      if (!['image/jpeg', 'image/webp', 'image/png'].includes(type))
        throw Error('Неизвестный формат ' + type)
      const first = c.placements.find((p) => p.asset === f.id && p.body)
      const title = first && c.byPath.get(first.page)?.title
      const alt =
        (first?.alt && !/^slide|^image|^\d/i.test(first.alt)
          ? first.alt
          : title || 'Архив лагеря «Водолей»') +
        ' · ' +
        f.id
      id = (
        await db.create({
          collection,
          depth: 0,
          data: {
            alt,
            source: 'Архив сайта vodoleycamp.ru',
            kind: f.group === 'design' ? 'illustration' : 'photo',
            approved: false,
          },
          file: upload(type, type === 'image/jpeg' ? 'jpg' : type.split('/')[1], photo),
        })
      ).id
    }
    known.set(key, id)
    created++
  }
  await each(
    unique.filter((f) => f.group !== 'video'),
    3,
    save,
  )
  for (const movie of unique.filter((f) => f.group === 'video')) await save(movie)
  for (const f of c.files) {
    const id = known.get(
      (f.group === 'video' ? 'clips' : f.group === 'documents' ? 'documents' : 'media') +
        ':' +
        f.sha256,
    )
    if (!id) throw Error('Не найдено соответствие ' + f.id)
    ids.set(f.id, id)
  }
  console.log({ files: ids.size, unique: unique.length, created })
  return ids
}
