import { cache } from 'react'
import { getPayload, type Where } from 'payload'
import config from '@payload-config'
import { publicRead } from './catalog'

export async function listAlbums(where: Where = {}, page = 1) {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'albums',
    ...publicRead,
    page,
    where,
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
