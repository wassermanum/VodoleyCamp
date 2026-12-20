import { sql } from '@payloadcms/db-postgres'
import {
  APIError,
  type CollectionBeforeValidateHook,
  type PayloadRequest,
  type TextField,
} from 'payload'
import { address } from './guards'

const latin = 'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(
  ' ',
)
const letters = Object.fromEntries(
  Array.from('абвгдеёжзийклмнопрстуфхцчшщъыьэюя', (letter, i) => [letter, latin[i]]),
)

const fallback = {
  news: 'novost',
  courses: 'proekt',
  albums: 'albom',
  pages: 'stranitsa',
  people: 'profil',
}
type AddressCollection = keyof typeof fallback

export function addressFromTitle(title: string, collection: AddressCollection) {
  return (
    title
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[ъь]/g, '')
      .replace(/[а-яё]/g, (letter) => letters[letter])
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-/, '')
      .slice(0, 84)
      .replace(/-$/, '') || fallback[collection]
  )
}

async function uniqueAddress(base: string, collection: AddressCollection, req: PayloadRequest) {
  // Serialize automatic assignments in the same collection until the new row commits.
  const adapter = req.payload.db
  const id = await req.transactionID
  const tx = id && (adapter.sessions?.[String(id)]?.db as typeof adapter.drizzle | undefined)
  if (!tx) throw new APIError('Не удалось создать адрес. Сохраните запись ещё раз.', 409)
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'vodoley.address.' + collection}))`)

  // A draft URL can differ from the URL stored in the main table before first publication.
  for (let first = 1; ; first += 12) {
    const candidates = Array.from({ length: 12 }, (_, i) =>
      first + i === 1 ? base : base + '-' + (first + i),
    )
    const query = {
      collection,
      req,
      overrideAccess: true,
      depth: 0,
      pagination: false,
      select: { slug: true },
      where: { slug: { in: candidates } },
    } as const
    const saved = await req.payload.find(query)
    const drafts = await req.payload.find({ ...query, draft: true })
    const taken = new Set([...saved.docs, ...drafts.docs].map((item) => item.slug))
    const available = candidates.find((candidate) => !taken.has(candidate))
    if (available) return available
  }
}

// Collection beforeValidate runs after field access. Editors cannot supply their own
// address, but the server-generated value is available for normal field validation.
export const assignAddress: CollectionBeforeValidateHook = async ({
  collection,
  req,
  data,
  operation,
  originalDoc,
}) => {
  if (!data) return data
  if (operation === 'update') {
    if (!data.slug && originalDoc?.slug) data.slug = originalDoc.slug
    return data
  }
  if (data.slug || data.importKey) return data
  const target = collection.slug as AddressCollection
  const title = target === 'people' ? data.name : data.title
  const base = addressFromTitle(typeof title === 'string' ? title : '', target)
  data.slug = await uniqueAddress(base, target, req)
  return data
}

const singleAddress = address as TextField & { hasMany?: false }
export const automaticAddress: TextField = {
  ...singleAddress,
  validate(value, options) {
    if (!value && (options.event === 'onChange' || !options.required)) return true
    return singleAddress.validate!(value, options)
  },
  disableDuplicate: true,
  access: {
    create: ({ req }) => req.user?.role === 'admin',
    update: ({ req }) => req.user?.role === 'admin',
  },
  admin: {
    position: 'sidebar',
    components: { Field: '/collections/AddressField#AddressField' },
  },
}
