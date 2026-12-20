import type { MetadataRoute } from 'next'
import { live, siteURL, sections } from '@/lib/content/site'
import { projectYear, validPeriod } from '@/lib/content/calendar'
import { publicRead } from '@/lib/content/catalog'
import { albumsWithPhotos } from '@/lib/content/photos'
import { getPayload } from 'payload'
import config from '@payload-config'
export const dynamic = 'force-dynamic'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!live) return []
  const urls = new Set([
    '/',
    '/sessions',
    '/parents',
    '/photos',
    ...Object.keys(sections)
      .filter((s) => s !== 'courses')
      .map((s) => '/' + s),
  ])
  const payload = await getPayload({ config })
  for (const collection of ['albums', 'sessions', 'pages', 'courses', 'news', 'people'] as const) {
    const where = collection === 'albums' ? await albumsWithPhotos() : undefined
    let page = 1
    for (;;) {
      const rows = await payload.find({
        collection,
        ...publicRead,
        where,
        depth: 0,
        page,
        limit: 100,
        sort: 'id',
      })
      for (const row of rows.docs) {
        if ('enrollment' in row && 'season' in row) {
          urls.add('/sessions/' + row.id)
          if (row.enrollment !== 'cancelled' && validPeriod(row))
            urls.add('/seasons/' + projectYear(row) + '/' + row.season)
        } else if (row.slug) {
          const prefix =
            'section' in row
              ? row.section
              : collection === 'albums'
                ? 'photos'
                : collection === 'people'
                  ? 'team'
                  : collection
          if ('listed' in row && !row.listed) continue
          urls.add('/' + prefix + '/' + row.slug)
        }
      }
      if (!rows.nextPage) break
      page = rows.nextPage
    }
  }
  return [...urls].map((p) => ({ url: new URL(p, siteURL).href }))
}
