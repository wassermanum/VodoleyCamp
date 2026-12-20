import { sql } from '@payloadcms/db-postgres'
import {
  APIError,
  ValidationError,
  type CollectionConfig,
  type CollectionSlug,
  type GlobalConfig,
  type PayloadRequest,
} from 'payload'

// Use the saved parent, never a populated relation, a partial API response or a draft version.
// Each query returns media IDs only. Documents, related programs and nested records have
// independent IDs and their own publication rules.
type Attachments = (id: number) => ReturnType<typeof sql>
const attachments = {
  albums: (id) => sql`
    select cover_id from albums where id = ${id}
    union all select file_id from albums_photos where _parent_id = ${id}`,
  programs: (id) => sql`
    select cover_id from programs where id = ${id}
    union all select image_id from programs_activities where _parent_id = ${id}
    union all select media_id from programs_rels
      where parent_id = ${id} and path in ('images', 'gallery')`,
  venues: (id) => sql`
    select cover_id from venues where id = ${id} and listed
    union all select r.media_id from venues_rels r join venues v on v.id = r.parent_id
      where v.id = ${id} and v.listed and r.path = 'gallery'`,
  people: (id) => sql`
    select portrait_id from people where id = ${id}
    union all select media_id from people_rels where parent_id = ${id} and path = 'images'`,
  reviews: (id) => sql`
    select r.media_id from reviews_rels r join reviews v on v.id = r.parent_id
      where v.id = ${id} and v.approved and v._status = 'published' and r.path = 'images'`,
  courses: (id) =>
    sql`select media_id from courses_rels where parent_id = ${id} and path = 'images'`,
  news: (id) => sql`select media_id from news_rels where parent_id = ${id} and path = 'images'`,
  pages: (id) => sql`select media_id from pages_rels where parent_id = ${id} and path = 'images'`,
} satisfies Partial<Record<CollectionSlug, Attachments>>

// The homepage shows the cover followed by up to five other distinct photos, or six
// gallery photos when there is no cover. Leave unused archive photos private.
const homepage: Attachments = (id) => sql`
  select photo from (
    select cover_id as photo, -1 as position from homepage where id = ${id}
    union all select media_id, "order" from homepage_rels where parent_id = ${id} and path = 'images'
  ) frames where photo is not null group by photo order by min(position) limit 6`

export async function photoTransaction(req: PayloadRequest) {
  const tx = await req.transactionID
  const adapter = req.payload.db
  const db = tx
    ? (adapter.sessions?.[String(tx)]?.db as typeof adapter.drizzle | undefined)
    : undefined
  if (!db) throw new APIError('Не найдена транзакция публикации фотографий.', 409)
  return db
}

async function publish(req: PayloadRequest, id: number, files: Attachments, album = false) {
  const db = await photoTransaction(req)
  if (!album) {
    await db.execute(
      sql`update media set approved = true where approved = false and id in (${files(id)})`,
    )
    return
  }

  // Match the public album access rule. Reject publication only when making private
  // photos accessible would expose them before the program is published.
  const result = await db.execute(sql`
    with pending as (
      select id from media where approved = false and id in (${files(id)})
    ), visible as (
      select a.id from albums a left join programs p on p.id = a.program_id
      where a.id = ${id} and a._status = 'published'
        and ((a.general and a.program_id is null) or p._status = 'published')
    ), published as (
      update media set approved = true where approved = false and id in (select id from pending)
        and exists (select 1 from visible)
    )
    select 1 where exists (select 1 from pending) and not exists (select 1 from visible)`)
  if (result.rows.length)
    throw new ValidationError({
      collection: 'albums',
      req,
      errors: [
        {
          path: 'program',
          message:
            'Сначала опубликуйте программу. Для общего альбома уберите смену и программу и отметьте «Общий альбом».',
        },
      ],
    })
}

export function photosForPublication(collection: CollectionConfig): CollectionConfig {
  if (!Object.hasOwn(attachments, collection.slug)) return collection
  const files = attachments[collection.slug as keyof typeof attachments]
  return {
    ...collection,
    hooks: {
      ...collection.hooks,
      afterChange: [
        async ({ req, doc, data }) => {
          if (!req.user) return
          if (collection.slug !== 'venues' && (doc._status ?? data._status) !== 'published') return
          await publish(req, doc.id, files, collection.slug === 'albums')
        },
        ...(collection.hooks?.afterChange ?? []),
      ],
    },
  }
}

export function photosForHomepage(global: GlobalConfig): GlobalConfig {
  if (global.slug !== 'homepage') return global
  return {
    ...global,
    hooks: {
      ...global.hooks,
      afterChange: [
        async ({ req, doc }) => {
          if (req.user) await publish(req, doc.id, homepage)
        },
        ...(global.hooks?.afterChange ?? []),
      ],
    },
  }
}
