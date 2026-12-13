import type { Payload } from 'payload'
import type { Detail, Directory, Listing, Rule } from './routes'

const visitor = { overrideAccess: false, draft: false, depth: 0 } as const
const directoryPaths = { albums: '/photos', people: '/team', venues: '/venues', videos: '/videos' }

// importKey is an internal field. Resolve only the IDs, then apply visitor access for every decision.
async function identifiers(db: Payload, collection: Detail | Listing, keys: string[]) {
  const rows = await db.find({
    collection,
    overrideAccess: true,
    draft: false,
    depth: 0,
    where: { importKey: { in: keys } },
    limit: keys.length,
    select: { _status: true },
  })
  return rows.docs.map((d) => d.id)
}

async function detail(db: Payload, collection: Detail, key: string) {
  const [id] = await identifiers(db, collection, [key])
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return null
  const doc = (
    await db.find({
      ...visitor,
      collection,
      where: { id: { equals: id } },
      limit: 1,
    })
  ).docs[0]
  if (!doc || doc._status !== 'published') return null
  if (collection === 'sessions') return '/sessions/' + id
  if (!('slug' in doc) || !doc.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(doc.slug)) return null
  const slug = doc.slug
  switch (collection) {
    case 'albums': {
      const items = await db.count({
        collection: 'album-items',
        overrideAccess: false,
        where: { album: { equals: id } },
      })
      return items.totalDocs ? '/photos/' + slug : null
    }
    case 'pages':
      return 'section' in doc && ['about', 'info', 'parents'].includes(doc.section)
        ? '/' + doc.section + '/' + slug
        : null
    case 'people':
      return '/team/' + slug
    case 'courses':
    case 'news':
      return '/' + collection + '/' + slug
  }
}

async function directory(db: Payload, collection: Directory) {
  const result = await db.count({
    collection: collection === 'albums' ? 'album-items' : collection,
    overrideAccess: false,
    where: collection === 'people' ? { listed: { equals: true } } : undefined,
  })
  return result.totalDocs ? directoryPaths[collection] : null
}

// WordPress used ten results per page. Locate the first matching item in the current public
// ordering instead of forwarding an obsolete page number (the current lists use twelve).
async function listing(db: Payload, rule: Extract<Rule, { kind: 'list' }>) {
  const { collection, category } = rule
  const ids = new Set(await identifiers(db, collection, rule.keys))
  if (!ids.size) return null
  const pageSize = 12
  const limit = 10 * pageSize
  let page = 1
  for (;;) {
    const rows = await db.find({
      ...visitor,
      collection,
      limit,
      page,
      select: { _status: true },
      sort: collection === 'news' ? ['-publishedAt', 'id'] : ['sortOrder', '-year', '-id'],
      where: category ? { category: { equals: category } } : undefined,
    })
    const i = rows.docs.findIndex((r) => ids.has(r.id))
    if (i !== -1) {
      const query = new URLSearchParams()
      if (category) query.set('category', category)
      const target = 1 + Math.floor(((page - 1) * limit + i) / pageSize)
      if (target > 1) query.set('page', String(target))
      return '/' + collection + (query.size ? '?' + query.toString() : '')
    }
    if (!rows.nextPage) return null
    page = rows.nextPage
  }
}

export async function resolveLegacy(db: Payload, rule: Rule): Promise<string | null> {
  switch (rule.kind) {
    case 'keep':
    case 'exclude':
      return null
    case 'detail':
      return detail(db, rule.collection, rule.key)
    case 'directory':
      return directory(db, rule.collection)
    case 'list':
      return listing(db, rule)
    case 'summer': {
      const ids = await identifiers(db, 'sessions', rule.keys)
      if (ids.length !== rule.keys.length) return null
      const { totalDocs } = await db.count({
        collection: 'sessions',
        overrideAccess: false,
        where: {
          id: { in: ids },
          season: { equals: 'summer' },
          startDay: {
            greater_than_equal: rule.year + '-01-01',
            less_than_equal: rule.year + '-12-31',
          },
        },
      })
      return totalDocs === ids.length ? '/seasons/' + rule.year + '/summer' : null
    }
  }
}
