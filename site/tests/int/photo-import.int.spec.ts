import { createHash, randomInt } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { getPayload } from 'payload'
import config from '@payload-config'
import { expect, it } from 'vitest'
import { planPhotos, verifiedFile } from '../../scripts/lib/photo-plan'
import { stagePhotos } from '../../scripts/lib/stage-photos'

const number = randomInt(10000000, 99000000)
const key = 'legacy:album:' + number
const album = {
  title: 'Проверка импорта',
  importKey: key,
  source: '/gallery/',
  fooId: number,
  year: '2025',
  coverAsset: 'cover',
  count: 3,
}
const positions = ['photo', 'copy', 'last'].map((asset, i) => ({
  asset,
  sortOrder: i + 1,
  albumKey: key,
}))
function asset(id: string, data: Buffer) {
  const group = id === 'cover' ? 'covers' : 'photos'
  return {
    id,
    group,
    file: 'media/' + group + '/' + id + '.jpg',
    status: 'verified',
    bytes: data.length,
    mime: 'image/jpeg',
    sha256: createHash('sha256').update(data).digest('hex'),
  }
}
it('detects missing and malformed photo sources before connecting to Payload', () => {
  const a = ['cover', 'photo', 'copy', 'last'].map((id) => asset(id, Buffer.from(id)))
  expect(() => planPhotos([album], positions.slice(1), a)).toThrow()
  expect(() => planPhotos([album], positions, a.slice(1))).toThrow()
  expect(() =>
    planPhotos([album], positions, [
      ...a,
      { ...asset('unused', Buffer.from('a')), file: 'media/photos/../../file.jpg' },
    ]),
  ).toThrow()
  expect(() =>
    planPhotos([album], positions, [
      ...a,
      { ...asset('unused', Buffer.from('a')), status: 'pending' },
    ]),
  ).toThrow()
})

it('preserves order and alias provenance, resumes, keeps drafts private and refuses editor conflicts', async () => {
  const db = await getPayload({ config })
  const root = await mkdtemp(path.join(tmpdir(), 'vodoley-photos-'))
  const storage = process.env.LOCAL_STORAGE_ROOT!
  const files = []
  for (const [id, background] of [
    ['cover', '#ffee11'],
    ['photo', '#112233'],
    ['copy', '#112233'],
    ['last', '#ffee00'],
    ['extra', '#336699'],
  ]) {
    const data = await sharp({ create: { width: 420, height: 280, channels: 3, background } })
      .jpeg()
      .toBuffer()
    const item = asset(id, data)
    await mkdir(path.dirname(path.join(root, item.file)), { recursive: true })
    await writeFile(path.join(root, item.file), data)
    files.push(item)
  }
  const plan = planPhotos([album], [...positions].reverse(), files)
  const pilot = planPhotos([album], positions, files, number)
  expect(plan.photos).toHaveLength(4)
  expect(pilot.photos).toHaveLength(3)
  expect(plan.groups[0].positions.map((p) => p.position)).toEqual([1, 1, 2])
  const existing = await db.create({
    collection: 'albums',
    draft: true,
    depth: 0,
    data: {
      importKey: key,
      title: album.title,
      year: 2025,
      slug: 'test-' + number,
      _status: 'draft',
    },
  })
  const where = { filename: { in: plan.photos.map((p) => p.filename) } }
  try {
    await expect(stagePhotos(db, root, storage, plan, false)).rejects.toThrow()
    expect((await db.count({ collection: 'media', where })).totalDocs).toBe(0)
    await stagePhotos(db, root, storage, pilot, true)
    const result = await stagePhotos(db, root, storage, plan, true)
    expect(await stagePhotos(db, root, storage, plan, false)).toEqual(result)
    expect(await stagePhotos(db, root, storage, plan, true)).toEqual(result)
    expect(
      (await db.countVersions({ collection: 'albums', where: { parent: { equals: existing.id } } }))
        .totalDocs,
    ).toBe(2)
    expect((await db.count({ collection: 'media', where })).totalDocs).toBe(4)
    expect((await db.count({ collection: 'media', where, overrideAccess: false })).totalDocs).toBe(
      0,
    )
    expect(
      (await db.count({ collection: 'album-items', where: { album: { equals: existing.id } } }))
        .totalDocs,
    ).toBe(0)
    const { frames } = result.albums[0]
    expect(frames[0].id).toBe(frames[1].id)
    const edited = [{ file: frames[2].id! }, { file: frames[0].id! }]
    await db.update({
      collection: 'albums',
      id: existing.id,
      draft: true,
      data: { photos: edited, _status: 'draft' },
    })
    await expect(stagePhotos(db, root, storage, plan, true)).rejects.toThrow(/состав/)
    const latest = await db.findByID({
      collection: 'albums',
      id: existing.id,
      depth: 0,
      draft: true,
    })
    expect(latest.photos?.map((p) => p.file)).toEqual(edited.map((p) => p.file))
    await writeFile(path.join(root, files[0].file), 'tampered')
    await expect(verifiedFile(root, files[0])).rejects.toThrow(/сумма/)
  } finally {
    await db.delete({ collection: 'albums', id: existing.id })
    await db.delete({ collection: 'media', where })
    await db.destroy()
    await rm(root, { recursive: true, force: true })
  }
}, 30000)
