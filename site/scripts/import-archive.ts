import 'dotenv/config'
import { getPayload } from 'payload'
import { readArchive, files } from './lib/archive-input'
import { stageArchive } from './lib/stage-archive'
import { requireLocalDatabase } from './lib/import-state'

const [directory, mode = '--plan', ...rest] = process.argv.slice(2)
if (
  !directory ||
  !['--plan', '--check', '--apply'].includes(mode) ||
  rest.length > 1 ||
  (rest.length && rest[0] !== '--reuse-pilot')
)
  throw new Error('pnpm import:archive <каталог архива> [--plan|--check|--apply] [--reuse-pilot]')
const archive = await readArchive(directory)
console.log(Object.fromEntries(files.map((k) => [k, archive[k].length])))
if (mode !== '--plan') {
  const connection = requireLocalDatabase(process.env.DATABASE_URL)
  if (!/_(?:test|staging)$/.test(connection.pathname))
    throw Error('Выберите отдельную базу с суффиксом _test или _staging.')
  const config = (await import('../src/payload.config')).default
  const payload = await getPayload({ config })
  try {
    const { created, unchanged, reused, review } = await stageArchive(
      payload,
      archive,
      mode === '--apply',
      rest.includes('--reuse-pilot'),
    )
    console.log({ created, unchanged, reused, review })
  } finally {
    await payload.destroy()
  }
}
