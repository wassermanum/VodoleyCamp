import { cache } from 'react'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { publicRead } from './catalog'
import { live } from './site'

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
    ...publicRead,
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
  return payload.find({
    collection: 'album-items',
    ...publicRead,
    page,
    limit: 24,
    sort: ['position', 'id'],
    depth: 1,
    where: { album: { equals: id } },
    select: { file: true, caption: true },
  })
}

export const getAlbum = cache(
  async (slug: string) => (await listAlbums({ slug: { equals: slug } })).docs[0],
)
