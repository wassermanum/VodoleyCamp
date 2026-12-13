import 'dotenv/config'
import path from 'node:path'
import { realpath } from 'node:fs/promises'
import { getPayload } from 'payload'
import { requireLocalDatabase } from './lib/import-state'
import { readContent } from './lib/content-source'
import { transferFiles } from './lib/content-files'
import { fillContent } from './lib/content-records'

const [input, mode = '--plan', ...rest] = process.argv.slice(2)
if (
  !input ||
  !['--plan', '--apply', '--check', '--files', '--trips', '--check-trips'].includes(mode) ||
  rest.length
)
  throw Error('pnpm import:content <архив> [--plan|--files|--apply|--check|--trips|--check-trips]')
const root = await realpath(input)
const content = await readContent(root)
console.log({
  pages: content.pages.length,
  files: content.files.length,
  documents: content.documents.length,
  videos: content.videos.length,
})
if (mode !== '--plan') {
  const url = requireLocalDatabase(process.env.DATABASE_URL)
  const target = process.env.LOCAL_STORAGE_ROOT
  if (
    !/_(?:test|staging)$/.test(url.pathname) ||
    process.env.SITE_MODE !== 'staging' ||
    process.env.TRIAL_BUILD === '1' ||
    !target ||
    !path.isAbsolute(target)
  )
    throw Error('Используйте копию на локальном стенде с отдельным хранилищем.')
  const storage = await realpath(target)
  const inside = (a: string, b: string) => {
    const relative = path.relative(a, b)
    return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
  }
  if (inside(root, storage) || inside(storage, root))
    throw Error('Хранилище пересекается с архивом')
  const config = (await import('../src/payload.config')).default
  const db = await getPayload({ config })
  try {
    const lock = await db.db.pool.connect()
    try {
      if (
        !(await lock.query("select pg_try_advisory_lock(hashtext('vodoley.photo-import')) as ok"))
          .rows[0].ok
      )
        throw Error('Другой импорт уже запущен')
      const ids = await transferFiles(
        db,
        content,
        storage,
        mode === '--files' || mode === '--apply',
      )
      if (mode !== '--files')
        console.log(
          await fillContent(
            db,
            content,
            ids,
            mode === '--apply' || mode === '--trips',
            mode === '--trips' || mode === '--check-trips',
          ),
        )
    } finally {
      lock.release(true)
    }
  } finally {
    await db.destroy()
  }
}
