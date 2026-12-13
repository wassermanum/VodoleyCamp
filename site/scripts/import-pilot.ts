import 'dotenv/config'
import { digest, importState, requireLocalDatabase } from './lib/import-state'
import { getPayload, type RequiredDataFromCollectionSlug } from 'payload'
import config from '../src/payload.config'

requireLocalDatabase(process.env.DATABASE_URL)
const payload = await getPayload({ config })
const tx = await payload.db.beginTransaction()
if (tx == null) throw new Error('Не удалось начать транзакцию.')
const req = { transactionID: tx }
import { pilotRecords, type Imported } from './lib/pilot-records'
async function save<C extends Imported>(
  collection: C,
  importKey: string,
  data: RequiredDataFromCollectionSlug<C>,
) {
  const importDigest = digest(data)
  const existing = (
    await payload.find({
      collection,
      req,
      overrideAccess: true,
      depth: 0,
      draft: collection !== 'venues',
      limit: 1,
      where: { importKey: { equals: importKey } },
    })
  ).docs[0]
  const state = importState(existing, data)
  if (state === 'unchanged') return existing.id
  if (state === 'edited' || state === 'conflict')
    throw new Error(
      'Обнаружены редакторские изменения. Автоматическая замена отменена. ' + importKey,
    )
  if (process.argv.includes('--check'))
    throw new Error('Проверка обнаружила изменение: ' + importKey)
  if (existing && !process.argv.includes('--accept-source-update'))
    throw new Error(
      'Изменился источник. Сверьте изменения с редактором перед обновлением ' + importKey,
    )
  const next = { ...data, importKey, importDigest }
  const doc = existing
    ? await payload.update({
        collection: collection as Imported,
        id: existing.id,
        req,
        depth: 0,
        data: next,
      })
    : await payload.create({ collection, req, depth: 0, data: next })
  return doc.id
}
try {
  const { program, venue, session, album } = await pilotRecords(save)
  await payload.db.commitTransaction(tx)
  console.log(
    'Шаблон /admin/collections/programs/' +
      program +
      ', заезд /sessions/' +
      session +
      ', альбом /photos/hogwarts-2024. ID:',
    { program, venue, session, album },
  )
} catch (error) {
  await payload.db.rollbackTransaction(tx)
  throw error
} finally {
  await payload.destroy()
}
