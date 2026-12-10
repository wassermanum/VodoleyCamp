import { getPayload } from 'payload'
import config from '@payload-config'
import { publicRead } from './catalog'
export async function listGuides(page: number) {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'pages',
    ...publicRead,
    depth: 0,
    page,
    limit: 24,
    sort: ['title', 'id'],
    select: { title: true, slug: true },
  })
}
export async function getGuide(slug: string) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'pages',
    ...publicRead,
    depth: 1,
    limit: 1,
    where: { slug: { equals: slug } },
  })
  return docs[0]
}
export async function globalContent<T extends 'site-settings' | 'homepage'>(slug: T) {
  const payload = await getPayload({ config })
  return payload.findGlobal({ slug, ...publicRead, depth: 0 })
}
