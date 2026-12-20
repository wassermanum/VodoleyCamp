import { cache } from 'react'
import { getPayload } from 'payload'
import config from '@payload-config'
import { reader } from './reader'
export async function listGuides(page: number, section: 'parents' | 'about' | 'info' = 'parents') {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'pages',
    ...(await reader()),
    depth: 0,
    page,
    limit: 24,
    // Keep individual guide addresses stable when surfacing them in the document centre.
    where: { section: section === 'info' ? { in: ['info', 'parents'] } : { equals: section } },
    sort: ['sortOrder', 'title', 'id'],
    select: { title: true, slug: true, section: true },
  })
}
export async function listDocuments() {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'documents',
    ...(await reader()),
    depth: 0,
    pagination: false,
    sort: ['title', 'id'],
  })
}
export const getGuide = cache(async (slug: string, section = 'parents') => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'pages',
    ...(await reader()),
    depth: 1,
    limit: 1,
    where: { slug: { equals: slug }, section: { equals: section } },
  })
  return docs[0]
})
export async function globalContent<T extends 'site-settings' | 'homepage'>(slug: T) {
  const payload = await getPayload({ config })
  return payload.findGlobal({ slug, ...(await reader()), depth: slug === 'homepage' ? 1 : 0 })
}
