/** One-way, local transfer from our own Payload installation. No users, archive HTML or credentials. */
import 'dotenv/config'
import { getPayload, type CollectionSlug } from 'payload'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import config from '../src/payload.config'

const db = new URL(process.env.DATABASE_URL || '')
if (!['localhost', '127.0.0.1'].includes(db.hostname) || process.env.SITE_MODE === 'public')
  throw Error('Use an isolated local copy of the project')
const output = path.resolve(process.argv[2] || '')
if (!process.argv[2] || output.startsWith(path.resolve('public')))
  throw Error('Specify a private export directory')
await mkdir(output, { recursive: true })
const app = await getPayload({ config })
const files = ['media', 'documents', 'clips']
const collections: CollectionSlug[] = [
  'programs',
  'venues',
  'people',
  'sessions',
  'courses',
  'pages',
  'news',
  'reviews',
  'videos',
  'albums',
  'media',
  'documents',
  'clips',
]
try {
  const bundle: Record<string, unknown[]> = {}
  for (const collection of collections) {
    const rows: unknown[] = []
    let page = 1
    for (;;) {
      const result = await app.find({
        collection,
        page,
        limit: 100,
        sort: 'id',
        depth: 0,
        draft: !files.includes(collection) && collection !== 'venues',
        overrideAccess: true,
        showHiddenFields: true,
      })
      for (const item of result.docs) {
        if (files.includes(collection)) {
          const {
            id,
            filename,
            alt,
            title,
            mimeType,
            approved,
            photoYear,
            photoSeason,
            photoProgram,
            photoCourse,
          } = item as unknown as Record<string, unknown>
          rows.push({
            id,
            filename,
            alt,
            title,
            mimeType,
            approved,
            photoYear,
            photoSeason,
            photoProgram,
            photoCourse,
          })
        } else {
          const row = { ...item } as Record<string, unknown>
          for (const key of Object.keys(row)) {
            if (key.startsWith('import') || key.startsWith('source') || key.startsWith('legacy'))
              delete row[key]
          }
          rows.push(row)
        }
      }
      if (!result.nextPage) break
      page = result.nextPage
    }
    bundle[collection] = rows
    console.log(collection, rows.length)
  }
  for (const slug of ['homepage', 'site-settings'] as const) {
    bundle[slug] = [await app.findGlobal({ slug, depth: 0, overrideAccess: true, draft: true })]
  }
  await writeFile(
    path.join(output, 'project.json'),
    JSON.stringify({ format: 'vodoley-1', data: bundle }),
    { flag: 'wx' },
  )
} finally {
  await app.destroy()
}
