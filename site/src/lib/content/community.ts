import { getPayload } from 'payload'
import config from '@payload-config'
import { cache } from 'react'
import { reader } from './reader'
import { getGuide } from './editorial'

export async function communityList(
  section: string,
  page: number,
  category?: string,
  venueID?: number,
) {
  const payload = await getPayload({ config })
  const options = { ...(await reader()), page, limit: 12, depth: 1 }
  switch (section) {
    case 'team':
      return payload.find({
        ...options,
        collection: 'people',
        where: { listed: { equals: true } },
        sort: ['sortOrder', 'name', 'id'],
      })
    case 'venues':
      return payload.find({
        ...options,
        collection: 'venues',
        where: venueID ? { id: { equals: venueID } } : undefined,
        sort: ['title', 'id'],
      })
    case 'news':
      return payload.find({
        ...options,
        collection: 'news',
        where: category ? { category: { equals: category } } : undefined,
        sort: ['-publishedAt', 'id'],
      })
    case 'videos':
      return payload.find({ ...options, collection: 'videos', sort: ['sortOrder', '-id'] })
    case 'courses':
      return payload.find({ ...options, collection: 'courses', sort: ['sortOrder', 'title', 'id'] })
    case 'reviews':
      return payload.find({
        ...options,
        collection: 'reviews',
        sort: ['sortOrder', '-year', '-id'],
      })
    default:
      return null
  }
}
export const communityDetail = cache(async (section: string, slug: string) => {
  if (section === 'about' || section === 'info') return getGuide(slug, section)
  if (section !== 'news' && section !== 'courses' && section !== 'team') return null
  const payload = await getPayload({ config })
  return (
    await payload.find({
      collection: section === 'team' ? 'people' : section,
      ...(await reader()),
      limit: 1,
      depth: 1,
      where: { slug: { equals: slug } },
    })
  ).docs[0]
})
