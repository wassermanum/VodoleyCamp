import 'dotenv/config'
import { readdir, realpath, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getPayload } from 'payload'
import { requireLocalDatabase } from './lib/import-state'
import { each, readPhotoPlan, verifiedFile } from './lib/photo-plan'
import { stagePhotos } from './lib/stage-photos'

const [directory, mode = '--plan', ...args] = process.argv.slice(2)
const album = args.find((arg) => arg.startsWith('--album='))?.slice(8)
const report = args.find((arg) => arg.startsWith('--report='))?.slice(9)
if (
  !directory ||
  !['--plan', '--apply', '--check'].includes(mode) ||
  args.length !== Number(!!album) + Number(!!report) ||
  (album && !/^[1-9]\d*$/.test(album)) ||
  (report && mode === '--plan')
)
  throw Error(
    'pnpm import:photos <архив> [--plan|--apply|--check] [--album=ID] [--report=путь.json]',
  )
const root = await realpath(directory)
const plan = await readPhotoPlan(root, album ? Number(album) : undefined)
console.log({
  albums: plan.groups.length,
  positions: plan.groups.reduce((n, g) => n + g.positions.length, 0),
  frames: plan.groups.reduce((n, g) => n + g.frames.length, 0),
  files: plan.photos.reduce((n, p) => n + p.aliases.length, 0),
  unique: plan.photos.length,
})
await each(plan.photos, 4, async (p) => {
  for (const a of p.aliases) await verifiedFile(root, a)
})
console.log('Проверены файлы и SHA-256.')
if (mode !== '--plan') {
  const url = requireLocalDatabase(process.env.DATABASE_URL)
  const target = process.env.LOCAL_STORAGE_ROOT
  if (
    !/_(test|staging)$/.test(url.pathname) ||
    !target ||
    !path.isAbsolute(target) ||
    process.env.SITE_MODE === 'public' ||
    process.env.TRIAL_BUILD === '1'
  )
    throw Error(
      'Нужна отдельная локальная база _test или _staging и абсолютный LOCAL_STORAGE_ROOT.',
    )
  const storage = await realpath(target)
  const relative = path.relative(root, storage)
  if (!relative || !(relative.startsWith('..' + path.sep) || path.isAbsolute(relative)))
    throw Error('Хранилище должно быть вне исходного архива.')
  if (report && (await readdir(path.dirname(report))).includes(path.basename(report)))
    throw Error('Укажите новое имя файла отчёта.')
  const config = (await import('../src/payload.config')).default
  const db = await getPayload({ config })
  try {
    // Keep a dedicated session until the last file and album have been checked.
    const lock = await db.db.pool.connect()
    try {
      const { rows } = await lock.query(
        "select pg_try_advisory_lock(hashtext('vodoley.photo-import')) as acquired",
      )
      if (!rows[0].acquired) throw Error('Другой импорт фотографий уже запущен.')
      const result = await stagePhotos(db, root, storage, plan, mode === '--apply')
      if (report)
        await writeFile(report, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    } finally {
      lock.release(true)
    }
  } finally {
    await db.destroy()
  }
}
