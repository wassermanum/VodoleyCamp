import { cache } from 'react'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { reader } from './reader'
import { live } from './site'

export const albumPageSize = 24

// Use the publication index with the visitor's permissions. Filtering before
// pagination keeps album counts and page boundaries in sync after a withdrawal.
export const albumsWithPhotos = cache(async (): Promise<Where> => {
  const payload = await getPayload({ config })
  const ids: number[] = []
  let page = 1
  for (;;) {
    const result = await payload.findDistinct({
      collection: 'album-items',
      field: 'album',
      overrideAccess: false,
      depth: 0,
      page,
      limit: 500,
      sort: 'album',
    })
    for (const { album } of result.values) ids.push(typeof album === 'number' ? album : album.id)
    if (!result.nextPage) return { id: { in: ids } }
    page = result.nextPage
  }
})

export async function listAlbums(where: Where = {}, page = 1) {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'albums',
    ...(await reader()),
    page,
    where: live ? { and: [where, await albumsWithPhotos()] } : where,
    sort: ['-year', 'id'],
    limit: 24,
    depth: 1,
    select: {
      title: true,
      year: true,
      slug: true,
      description: true,
      cover: true,
      program: true,
      session: true,
      sourceURL: true,
    },
  })
}
export async function albumItems(id: number, page = 1) {
  const payload = await getPayload({ config })
  const access = await reader()
  if (access.draft) {
    const album = await payload.findByID({
      collection: 'albums',
      id,
      ...access,
      depth: 0,
      disableErrors: true,
      select: { photos: true },
    })
    const all = album?.photos ?? []
    const frames = all.slice((page - 1) * albumPageSize, page * albumPageSize)
    const ids = frames.map((r) => (typeof r.file === 'object' ? r.file?.id : r.file))
    // A draft may contain an empty row. Preserve its slot without querying
    // the whole library if all the rows in this page are incomplete.
    const fileIDs = ids.filter(Number.isSafeInteger)
    const files = fileIDs.length
      ? (
          await payload.find({
            collection: 'media',
            ...access,
            depth: 0,
            limit: albumPageSize,
            where: { id: { in: fileIDs } },
          })
        ).docs
      : []
    const byId = new Map(files.map((f) => [f.id, f]))
    return {
      docs: frames.map((r, i) => ({ ...r, file: byId.get(ids[i]) })),
      totalDocs: all.length,
      prevPage: page > 1 ? page - 1 : null,
      nextPage: page * albumPageSize < all.length ? page + 1 : null,
    }
  }
  return payload.find({
    collection: 'album-items',
    ...access,
    page,
    limit: albumPageSize,
    sort: ['position', 'id'],
    depth: 1,
    where: { album: { equals: id } },
    select: { file: true, caption: true },
  })
}

export const getAlbum = cache(
  async (slug: string) => (await listAlbums({ slug: { equals: slug } })).docs[0],
)
