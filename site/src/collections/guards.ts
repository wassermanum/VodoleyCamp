import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeOperationHook,
  type TextField,
} from 'payload'
import { sql } from '@payloadcms/db-postgres'

export const replacementGuide =
  'Чтобы заменить файл, создайте новую запись. Проверьте и одобрите её, выберите в нужных материалах и снимите допуск со старой записи.'

// Payload replaces old bytes before field validation and beforeChange.
// Keep originals and generated sizes immutable, including on bulk updates.
export const protectUpload: CollectionBeforeOperationHook<'media' | 'documents' | 'clips'> = ({
  operation,
  args,
  req,
}) => {
  if (operation !== 'create' && operation !== 'update') return
  if (args.overwriteExistingFiles) throw new APIError(replacementGuide, 409)
  if (operation !== 'update') return
  const edits = req.query?.uploadEdits as
    | {
        crop?: unknown
        heightInPixels?: number
        widthInPixels?: number
        focalPoint?: { x: number; y: number }
      }
    | undefined
  // The admin UI can submit an unchanged focal point on a metadata-only save.
  const point = edits?.focalPoint
  const refocus = point && (point.x !== args.data?.focalX || point.y !== args.data?.focalY)
  if (req.file || edits?.crop || edits?.heightInPixels || edits?.widthInPixels || refocus)
    throw new APIError(replacementGuide, 409)
}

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
  const clip = collection.slug === 'clips'
  // A row lock excludes new foreign key references while this transaction removes the file.
  await db.execute(
    clip
      ? sql`select id from clips where id=${key} for update`
      : media
        ? sql`select id from media where id=${key} for update`
        : sql`select id from documents where id=${key} for update`,
  )
  const deps = clip
    ? sql`
 select 'Видео' as label,id as owner from videos where clip_id=${key}
 union all select 'Версия видео',id from _videos_v where version_clip_id=${key}
 `
    : media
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
 union all select 'Место проведения',id from venues where cover_id=${key}
 union all select 'Галерея места проведения',parent_id from venues_rels where media_id=${key}
 union all select 'Обложка главной',id from homepage where cover_id=${key}
 union all select 'Главная',parent_id from homepage_rels where media_id=${key}
 union all select 'Программа',parent_id from programs_rels where media_id=${key}
 union all select 'Версия программы',parent_id from _programs_v_rels where media_id=${key}
 union all select 'Памятка',parent_id from pages_rels where media_id=${key}
 union all select 'Версия памятки',parent_id from _pages_v_rels where media_id=${key}
 union all select 'Профиль',parent_id from people_rels where media_id=${key}
 union all select 'Версия профиля',parent_id from _people_v_rels where media_id=${key}
 union all select 'Новость',parent_id from news_rels where media_id=${key}
 union all select 'Версия новости',parent_id from _news_v_rels where media_id=${key}
 union all select 'Отзыв',parent_id from reviews_rels where media_id=${key}
 union all select 'Версия отзыва',parent_id from _reviews_v_rels where media_id=${key}
 union all select 'Курс',parent_id from courses_rels where media_id=${key}
 union all select 'Версия курса',parent_id from _courses_v_rels where media_id=${key}
 `
      : sql`
 select 'Страница' as label, parent_id as owner from pages_rels where documents_id=${key}
 union all select 'Версия страницы',parent_id from _pages_v_rels where documents_id=${key}
 union all select 'Новость',parent_id from news_rels where documents_id=${key}
 union all select 'Версия новости',parent_id from _news_v_rels where documents_id=${key}
 `
  const result = await db.execute(sql`select distinct label,owner from (${deps}) as refs limit 12`)
  if (result.rows.length)
    throw new APIError(
      'Файл используется. Снимите допуск к публикации. ' +
        result.rows.map((v) => v.label + ' №' + v.owner).join(', '),
      409,
    )
}

export const address: TextField = {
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
