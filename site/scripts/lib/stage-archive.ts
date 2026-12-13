import type { DataFromCollectionSlug, Payload } from 'payload'
import {
  courseSchedule,
  lexical,
  pageSection,
  season,
  sessions,
  slug,
  type Archive,
} from './archive-input'
import { digest, importState } from './import-state'
import { pilotRecords } from './pilot-records'

type Target = keyof Archive | 'programs'
type Fields<C extends Target> = Partial<DataFromCollectionSlug<C>>
export async function stageArchive(
  payload: Payload,
  archive: Archive,
  apply: boolean,
  reusePilot = false,
) {
  const tx = await payload.db.beginTransaction()
  if (tx == null) throw Error('Нет транзакции импорта')
  const req = { transactionID: tx }
  const totals = { created: 0, unchanged: 0, reused: 0 }
  const ids: Record<string, number> = {}
  const review: string[] = []
  try {
    const pilot = new Map<string, number>()
    if (reusePilot) {
      const autumn = archive.sessions.find((s) => s.source === '/autumn-2026-1smena/')
      const gallery = archive.albums.find((a) => a.fooId === 14043)
      const offer = autumn?.offer
      if (
        !offer ||
        offer.start !== '2026-10-25' ||
        offer.end !== '2026-10-31' ||
        offer.minAge !== 7 ||
        offer.maxAge !== 16 ||
        offer.rub !== 35000 ||
        !/непецино/i.test(autumn?.body ?? '') ||
        gallery?.year !== '2024' ||
        gallery.source !== '/foto/gallery/osen-2024-puteshestvie-v-hogvarts/'
      )
        throw Error('Условия в архиве не совпадают с пилотным переносом.')
      await pilotRecords(async (collection, importKey, data) => {
        const row = (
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
        if (importState(row, data) !== 'unchanged' || ('listed' in row && !row.listed))
          throw Error('Нет проверенной пилотной записи или она изменена. ' + importKey)
        pilot.set(importKey, row.id)
        return row.id
      })
    }
    async function save<C extends Target>(collection: C, importKey: string, input: Fields<C>) {
      if (Object.hasOwn(ids, importKey)) throw Error('Повтор ключа ' + importKey)
      const reused = pilot.get(importKey)
      if (reused !== undefined) {
        totals.reused++
        return (ids[importKey] = reused)
      }
      const data = JSON.parse(
        JSON.stringify({
          ...input,
          ...(collection === 'venues' ? { listed: false } : { _status: 'draft' }),
        }),
      )
      const current = (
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
      const state = importState(current, data)
      if (state === 'unchanged') {
        totals.unchanged++
        return (ids[importKey] = current.id)
      }
      if (state !== 'new' || !apply)
        throw Error(
          'Сверка ' + collection + ' ' + importKey + ' (' + state + '). Изменения отменены.',
        )
      // Explicit field allowlists below. No imported access flags, media, booking URLs or user IDs.
      const doc = await payload.create({
        collection,
        req,
        draft: collection !== 'venues',
        depth: 0,
        data: { ...data, importKey, importDigest: digest(data) },
      })
      totals.created++
      return (ids[importKey] = doc.id)
    }
    for (const entry of archive.news) {
      if (!entry.body) review.push(entry.importKey)
      await save('news', entry.importKey, {
        title: entry.title,
        slug: slug(entry),
        body: entry.body,
        category: entry.category?.[0],
        publishedAt: new Date(entry.publishedAt!).toISOString(),
      })
    }
    for (const entry of archive.pages) {
      await save('pages', entry.importKey, {
        title: entry.title,
        section: pageSection(entry.source),
        slug: slug(entry),
        body: lexical(entry.body!),
      })
    }
    for (const entry of archive.people) {
      await save('people', entry.importKey, {
        name: entry.title,
        slug: slug(entry),
        bio: entry.body,
        listed: entry.inTeamList === true,
        sortOrder: entry.sortOrder ?? 0,
      })
    }
    for (const entry of archive.reviews) {
      await save('reviews', entry.importKey, {
        title: entry.title,
        body: entry.body,
        approved: false,
        sortOrder: entry.sortOrder,
      })
    }
    for (const entry of archive.courses) {
      const schedule = courseSchedule(entry.body!)
      if (!schedule.groups.length || !schedule.period || !schedule.fee) review.push(entry.importKey)
      await save('courses', entry.importKey, {
        title: entry.title,
        slug: slug(entry),
        body: entry.body,
        ...schedule,
      })
    }
    let nepetsino: number | undefined
    for (const entry of archive.venues) {
      const locality = entry.body?.match(/Местоположение:\s*([^\n]+)/i)?.[1]?.trim()
      if (!locality) throw Error('Нет места у ' + entry.importKey)
      const isPilot = /непецино/i.test(entry.title)
      const id = await save('venues', isPilot ? 'vodoleycamp:venue:nepetsino' : entry.importKey, {
        title: entry.title,
        locality,
      })
      if (isPilot) nepetsino = id
    }
    let autumn: number | undefined
    for (const entry of archive.sessions) {
      const offer = entry.offer
      const plan = sessions.find((q) => q.path === entry.source)
      const isPilot = plan?.path === '/autumn-2026-1smena/'
      const key = isPilot ? 'vodoleycamp:session:autumn-2026-1smena' : entry.importKey
      const conditions: Fields<'sessions'> = {
        edition: entry.title,
        dayCamp: entry.source === '/citycamp-2025-3/',
        sourceNotes: entry.body,
        enrollment: 'closed',
        timeZone: 'Europe/Moscow',
      }
      if (plan && offer && nepetsino && /непецино/i.test(entry.body!)) {
        const program = await save(
          'programs',
          isPilot ? 'vodoleycamp:program:hogwarts' : 'legacy:program:' + plan.slug,
          { title: plan.title, slug: plan.slug, themeKey: 'default', summary: entry.title },
        )
        if (isPilot) autumn = program
        Object.assign(conditions, {
          program,
          venue: nepetsino,
          startDay: offer.start,
          endDay: offer.end,
          minAge: offer.minAge,
          maxAge: offer.maxAge,
          price: offer.rub,
          season: season(offer.start),
        })
      } else review.push(key)
      await save('sessions', key, conditions)
    }
    for (const entry of archive.albums) {
      const isPilot = entry.fooId === 14043
      const general = entry.title === entry.year
      if (!general && !isPilot) review.push(entry.importKey)
      await save('albums', isPilot ? 'vodoleycamp:album:hogwarts-2024' : entry.importKey, {
        title: entry.title,
        year: Number(entry.year),
        slug: isPilot ? 'hogwarts-2024' : 'album-' + entry.fooId,
        general,
        program: isPilot ? autumn : undefined,
      })
    }
    if (reusePilot && totals.reused !== 4) throw Error('Проверьте связи четырёх пилотных записей.')
    if (apply) await payload.db.commitTransaction(tx)
    else await payload.db.rollbackTransaction(tx)
    return { ...totals, review, ids }
  } catch (e) {
    await payload.db.rollbackTransaction(tx)
    throw e
  }
}
