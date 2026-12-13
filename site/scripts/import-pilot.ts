import 'dotenv/config'
import { digest, importState, requireLocalDatabase } from './lib/import-state'
import { getPayload, type RequiredDataFromCollectionSlug } from 'payload'
import config from '../src/payload.config'

requireLocalDatabase(process.env.DATABASE_URL)
const payload = await getPayload({ config })
const tx = await payload.db.beginTransaction()
if (tx == null) throw new Error('Не удалось начать транзакцию.')
const req = { transactionID: tx }
type Imported = 'programs' | 'sessions' | 'venues' | 'albums'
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
  const program = await save('programs', 'vodoleycamp:program:hogwarts', {
    title: 'Путешествие в Хогвартс',
    slug: 'puteshestvie-v-hogvarts',
    themeKey: 'default',
    _status: 'published',
    summary:
      'Осенняя ролевая программа по миру Гарри Поттера. Участники распределяются по факультетам и проходят задания школы волшебства.',
    activities: [
      { title: 'Квиддич', description: 'Турнир между факультетами.' },
      {
        title: 'Мастерские',
        description: 'Участники делают волшебную палочку и пробуют зельеварение.',
      },
    ],
  })
  const venue = await save('venues', 'vodoleycamp:venue:nepetsino', {
    title: 'Детский дом отдыха «Непецино»',
    locality: 'Непецино, Московская область',
  })
  const session = await save('sessions', 'vodoleycamp:session:autumn-2026-1smena', {
    program,
    venue,
    startDay: '2026-10-25',
    endDay: '2026-10-31',
    timeZone: 'Europe/Moscow',
    season: 'autumn',
    minAge: 7,
    maxAge: 16,
    price: 35000,
    enrollment: 'closed',
    _status: 'published',
    transfer: 'Трансфер из Москвы и обратно входил в стоимость.',
  })
  const album = await save('albums', 'vodoleycamp:album:hogwarts-2024', {
    title: 'Путешествие в Хогвартс',
    year: 2024,
    program,
    slug: 'hogwarts-2024',
    _status: 'published',
    sourceURL: 'https://vodoleycamp.ru/foto/gallery/osen-2024-puteshestvie-v-hogvarts/',
    description: 'Осенний фотоальбом 2024 года доступен на сайте лагеря.',
  })
  await payload.db.commitTransaction(tx)
  console.log(
    'Программа /programs/puteshestvie-v-hogvarts, заезд /sessions/' +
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
