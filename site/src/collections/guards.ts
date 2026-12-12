import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type Field,
} from 'payload'
import { sql } from '@payloadcms/db-postgres'

// Check every persisted reference, including historical versions, before Payload touches the disk.
// A failed FK constraint alone cannot restore the original or its derivatives.
export const guardUpload: CollectionBeforeDeleteHook = async ({ req, id, collection }) => {
  const tx = req.transactionID && (await req.transactionID)
  const adapter = req.payload.db
  const db = tx
    ? (adapter.sessions?.[String(tx)]?.db as typeof adapter.drizzle | undefined)
    : adapter.drizzle
  if (!db) throw new APIError('Не найдена транзакция удаления файла.', 409)
  const key = Number(id)
  const media = collection.slug === 'media'
  // A row lock excludes new foreign key references while this transaction removes the file.
  await db.execute(
    media
      ? sql`select id from media where id=${key} for update`
      : sql`select id from documents where id=${key} for update`,
  )
  const deps = media
    ? sql`
 select 'Индекс альбома' as label,album_id as owner from album_items where file_id=${key}
 union all select 'Фото альбома',_parent_id from albums_photos where file_id=${key}
 union all select 'Обложка альбома',id from albums where cover_id=${key}
 union all select 'Версия альбома',_parent_id from _albums_v_version_photos where file_id=${key}
 union all select 'Версия обложки альбома',id from _albums_v where version_cover_id=${key}
 union all select 'Программа',id from programs where cover_id=${key}
 union all select 'Занятие',_parent_id from programs_activities where image_id=${key}
 union all select 'Версия программы',id from _programs_v where version_cover_id=${key}
 union all select 'Версия занятий',_parent_id from _programs_v_version_activities where image_id=${key}
 union all select 'Портрет',id from people where portrait_id=${key}
 union all select 'Версия портрета',id from _people_v where version_portrait_id=${key}
 union all select 'Площадка',id from venues where cover_id=${key}
 `
    : sql`
 select 'Страница' as label, parent_id as owner from pages_rels where documents_id=${key}
 union all select 'Версия страницы',parent_id from _pages_v_rels where documents_id=${key}
 `
  const result = await db.execute(sql`select distinct label,owner from (${deps}) as refs limit 12`)
  if (result.rows.length)
    throw new APIError(
      'Файл используется. Снимите допуск к публикации. ' +
        result.rows.map((v) => v.label + ' №' + v.owner).join(', '),
      409,
    )
}

export const address: Field = {
  name: 'slug',
  label: 'Постоянный адрес',
  type: 'text',
  required: true,
  unique: true,
  validate: (s: string | null | undefined) =>
    Boolean(s && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) ||
    'Используйте строчные латинские буквы, цифры и дефисы.',
  admin: { description: 'Можно исправить до первой публикации.' },
}
export const protectSlug: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  collection,
  req,
}) => {
  if (!originalDoc?.slug || data.slug === undefined || data.slug === originalDoc.slug) return data
  const published =
    originalDoc._status === 'published' ||
    (
      await req.payload.findVersions({
        collection: collection.slug,
        req,
        depth: 0,
        limit: 1,
        overrideAccess: true,
        where: {
          and: [
            { parent: { equals: originalDoc.id } },
            { 'version._status': { equals: 'published' } },
          ],
        },
      })
    ).totalDocs
  if (published)
    throw new APIError(
      'Адрес опубликованного материала закреплён. Для переноса нужен редирект.',
      409,
    )
  return data
}
