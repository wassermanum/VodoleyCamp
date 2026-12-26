import type { DataFromCollectionSlug, Payload } from 'payload'
import type { Content } from './content-source'
import { archivedTrip, describe, homepage, images, sections } from './content-sections'
import { lexical, sessions } from './archive-input'
import { cityCounselor, tripPhotos, tripTeam, tripTerms, venueFields } from './trip-sections'
import { digest } from './import-state'

type Target =
  | 'programs'
  | 'sessions'
  | 'people'
  | 'venues'
  | 'pages'
  | 'albums'
  | 'news'
  | 'courses'
  | 'reviews'
  | 'videos'
type Fields = Record<string, unknown>
const empty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)
function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k, v]) => k !== 'id' && !empty(v))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => [key, comparable(v)]),
    )
  return value
}
export function additions(record: Fields, proposed: Fields, label: string, previous: Fields = {}) {
  const update: Fields = {}
  for (const [key, value] of Object.entries(proposed)) {
    const same = (other: unknown) =>
      digest(comparable(record[key] ?? null)) === digest(comparable(other ?? null))
    // Only redistribute a field that still exactly matches the old import.
    if (same(value)) continue
    if (Object.hasOwn(previous, key) && same(previous[key])) {
      update[key] = value
      continue
    }
    if (empty(value)) continue
    if (!empty(record[key])) throw Error('Изменено вручную: ' + label + ' / ' + key)
    update[key] = value
  }
  return update
}
export async function fillContent(
  db: Payload,
  c: Content,
  ids: Map<string, number>,
  apply: boolean,
  tripsOnly = false,
) {
  const transactionID = await db.db.beginTransaction()
  if (!transactionID) throw Error('Нужны транзакции')
  const req = { transactionID }
  let changed = 0
  const warnings: string[] = []
  const plans = new Map<string, number>()
  const people = new Map<string, number>()
  const linksBySession = new Map<string, number>()
  const linked = (source: string) =>
    c.documents.filter((d) => d.pages.includes(source)).map((d) => ids.get(d.asset)!)
  const check = (label: string) => {
    if (!apply) throw Error('Не перенесено ' + label)
    changed++
  }
  async function fill<C extends Target>(
    collection: C,
    key: string,
    fields: Partial<DataFromCollectionSlug<C>>,
    create: boolean | Partial<DataFromCollectionSlug<C>> = false,
    previous: Fields = {},
  ) {
    const draft = collection !== 'venues'
    const rows = await db.find({
      collection,
      req,
      draft,
      depth: 0,
      limit: 2,
      where: { importKey: { equals: key } },
    })
    const row = rows.docs[0]
    if (!row) {
      if (!create) throw Error('Сначала выполните текстовый импорт: ' + key)
      check(key)
      const data = JSON.parse(
        JSON.stringify({
          ...fields,
          // Editorial defaults only on first import. Keep them out of source comparisons.
          ...(typeof create === 'object' ? create : {}),
          importKey: key,
          importDigest: digest(fields),
          ...(draft ? { _status: 'draft' } : { listed: false }),
        }),
      )
      const doc = await db.create({ collection, req, depth: 0, draft, data })
      return doc.id
    }
    if (rows.totalDocs !== 1) throw Error('Неоднозначный ключ ' + key)
    const patch = additions(row as unknown as Fields, fields, key, previous)
    if (
      collection === 'sessions' &&
      'loyaltyOffers' in patch &&
      !('loyaltyOffers' in row && row.loyaltyOffers?.length)
    )
      patch.loyaltyEnabled = true
    if (Object.keys(patch).length) {
      check(key)
      await db.update({
        collection,
        req,
        id: row.id,
        draft,
        depth: 0,
        data: JSON.parse(JSON.stringify({ ...patch, ...(draft ? { _status: 'draft' } : {}) })),
      })
    }
    return row.id
  }
  try {
    const photos = tripPhotos(c, ids)
    if (tripsOnly) {
      const current = await db.find({
        collection: 'people',
        req,
        depth: 0,
        draft: true,
        pagination: false,
        limit: 0,
      })
      for (const entry of c.archive.people) {
        const person = current.docs.find((doc) => doc.importKey === entry.importKey)
        if (!person) throw Error('Не найден профиль ' + entry.importKey)
        people.set(entry.source, person.id)
      }
    } else {
      const archive = (
        await db.find({
          collection: 'archive-entries',
          req,
          limit: 0,
          pagination: false,
          depth: 0,
          select: { source: true, checksum: true },
        })
      ).docs
      const checks = new Map(archive.map((r) => [r.source, r.checksum]))
      for (const p of c.pages) {
        const { path: source, title, kind, text: body, ...page } = p
        const details = {
          ...page,
          links: c.links.filter((l) => l.path === source),
          placements: c.placements.filter((l) => l.page === source),
          ...(source === '/' ? { navigation: c.navigation, shared: c.shared } : {}),
          documents: c.documents.filter((d) => d.pages.includes(source)),
          videos: c.videos.filter((v) => v.pages.includes(source)),
        }
        const data = { source, title, kind, body, details }
        const checksum = digest(data)
        if (checks.has(source)) {
          if (checks.get(source) !== checksum) throw Error('Источник изменился ' + source)
          continue
        }
        check(source)
        await db.create({
          collection: 'archive-entries',
          data: { ...data, checksum },
          req,
          depth: 0,
        })
      }
      for (const v of c.videos)
        await fill(
          'videos',
          v.importKey,
          { title: v.title, url: v.url, sortOrder: v.sortOrder, clip: ids.get(v.asset) },
          true,
        )
      for (const entry of c.archive.people) {
        const portraits = images(c, ids, entry.source, ['image'])
        const portrait = portraits[0]
        if (portraits.length !== 1) throw Error('Проверьте портрет ' + entry.source)
        const more = images(c, ids, entry.source, ['original']).filter((id) => id !== portrait)
        people.set(entry.source, await fill('people', entry.importKey, { portrait, images: more }))
      }
      for (const entry of c.archive.news) {
        const assets = images(c, ids, entry.source)
        const video = c.videos.find((v) => v.pages.includes(entry.source))
        await fill('news', entry.importKey, {
          images: assets,
          documents: linked(entry.source),
          url: video?.url,
        })
        if (!entry.body) warnings.push('Только заголовок и изображение: ' + entry.source)
      }
      for (const entry of c.archive.reviews)
        if (entry.assets?.length)
          await fill('reviews', entry.importKey, { images: entry.assets.map((k) => ids.get(k)!) })
      for (const entry of c.archive.courses)
        await fill('courses', entry.importKey, { images: images(c, ids, entry.source) })
      for (const entry of c.archive.pages)
        await fill('pages', entry.importKey, {
          images: images(c, ids, entry.source),
          documents: linked(entry.source),
        })
    }
    // The last counselor in the city project has a portrait but no separate profile.
    const portrait = ids.get(cityCounselor.portrait)
    if (!portrait || images(c, ids, '/citycamp-2025-3/').at(-1) !== portrait)
      throw Error('Проверьте портрет вожатого городского проекта')
    people.set(
      cityCounselor.source,
      await fill(
        'people',
        'legacy:person:city-suloev',
        {
          name: cityCounselor.title,
          portrait,
        },
        { listed: false },
      ),
    )
    const locations = c.placements.filter(
      (p) => p.page === '/about-us/locations/' && p.body && p.role === 'image',
    )
    if (locations.length !== c.archive.venues.length) throw Error('Не совпадает список площадок')
    const nepecino = c.placements.find(
      (p) => p.page === '/winter2027/' && p.role === 'slider' && p.body,
    )
    for (const [index, v] of c.archive.venues.entries()) {
      const main = /непецино/i.test(v.title)
      if (tripsOnly && !main) continue
      const cover = main && nepecino ? nepecino : locations[index]
      await fill('venues', main ? 'vodoleycamp:venue:nepetsino' : v.importKey, {
        cover: ids.get(cover.asset),
        website: v.links?.[0]?.href,
        ...(main ? venueFields(c.byPath.get('/winter2027/')!, photos('/winter2027/').venue) : {}),
      })
    }
    for (const entry of c.archive.sessions) {
      const p = c.byPath.get(entry.source)!
      const extra = archivedTrip(p)
      const info = sessions.find((q) => q.path === entry.source) ?? extra
      if (!info) {
        if (entry.source !== '/winter-2026/') throw Error('Неизвестный заезд ' + entry.source)
        warnings.push('Заголовок и условия относятся к разным сменам: ' + p.path)
        if (tripsOnly) continue
        await fill(
          'pages',
          'legacy:archive:winter-2026',
          {
            title: 'Зимняя смена · архивные сведения',
            slug: 'archive-winter-2026',
            section: 'info',
            body: lexical(
              'Архив. На старой странице заголовок и условия относятся к разным сменам. Запись недоступна.\\n\\n' +
                p.text,
            ),
            images: images(c, ids, p.path),
          },
          true,
        )
        continue
      }
      const pilot = p.path === '/autumn-2026-1smena/'
      const description = describe(p)
      if (description.conflict) warnings.push('Количество приёмов пищи требует сверки: ' + p.path)
      const sources = images(c, ids, p.path, ['background', 'image', 'original', 'slider'])
      const posters = images(c, ids, p.path, ['background'])
      const cover = posters[0] ?? sources[0]
      const team = [
        ...new Set(
          c.links
            .filter(
              (l) => l.path === p.path && l.href.startsWith('https://vodoleycamp.ru/coaches/'),
            )
            .map((l) => people.get(new URL(l.href).pathname))
            .filter((v): v is number => !!v),
        ),
      ]
      const frames = photos(p.path)
      const terms = tripTerms(p, description)
      // The old title named a particular year. Leave the dated title in the source archive.
      const [summary, ...story] = description.program.legend.split('\n\n')
      if (!summary) throw Error('Нет вступления программы ' + p.path)
      const program = await fill(
        'programs',
        pilot ? 'vodoleycamp:program:hogwarts' : 'legacy:program:' + info.slug,
        {
          ...description.program,
          summary,
          legend: story.join('\n\n') || null,
          cover,
          images: frames.images.filter((id) => id !== cover),
          gallery: frames.gallery,
          notes: terms.notes,
          ...(extra ? { title: info.title, slug: info.slug, themeKey: 'default' } : {}),
        },
        extra ? { archived: true } : false,
        {
          images: sources.filter((id) => id !== cover),
          summary: entry.title,
          legend: description.program.legend,
        },
      )
      plans.set(info.slug, program)
      const venue = extra
        ? await fill(
            'venues',
            'legacy:venue:' + (extra.max === 14 ? 'theatre' : 'komanda'),
            {
              title: extra.venue,
              locality: extra.locality,
              ...venueFields(
                extra.max === 14 ? p : c.byPath.get('/spring-2026-childrens/')!,
                photos('/spring-2026-childrens/').venue,
              ),
            },
            true,
          )
        : undefined
      const session = await fill(
        'sessions',
        pilot ? 'vodoleycamp:session:autumn-2026-1smena' : entry.importKey,
        {
          ...description.session,
          ...terms.session,
          included: null,
          edition: null,
          accommodation: p.path === '/slavyanskaya-saga-2026/' ? sections(p).get(18)?.[1] : null,
          team: tripTeam(c, p, people, team),
          ...(extra ? { ...extra.dates, venue, program } : {}),
        },
        false,
        {
          edition: entry.title,
          included: description.session.included,
          accommodation: description.session.accommodation,
          schedule: description.session.schedule,
          team: team.map((person) => ({ person, role: 'Команда смены' })),
        },
      )
      linksBySession.set(info.slug, session)
    }
    if (!tripsOnly) {
      const associations: [RegExp, string][] = [
        [/путешествие в хогвартс/i, 'puteshestvie-v-hogvarts'],
        [/славянская сага/i, 'slavyanskaya-saga'],
        [/яркие люди/i, 'yarkie-lyudi'],
        [/струны мира/i, 'struny-mira'],
        [/короткометражка/i, 'korotkometrazhka'],
        [/кругосветка/i, 'krugosvetka'],
        [/маленьким принцем/i, 'malenkiy-princ'],
      ]
      for (const a of c.archive.albums) {
        const slug = associations.find(([pattern]) => pattern.test(a.title))?.[1]
        if (!slug || !plans.has(slug)) continue
        const session =
          [16001, 15797, 15830, 15860].includes(a.fooId!) ||
          (a.year === '2024' && slug === 'malenkiy-princ')
            ? linksBySession.get(slug)
            : undefined
        await fill('albums', a.fooId === 14043 ? 'vodoleycamp:album:hogwarts-2024' : a.importKey, {
          program: plans.get(slug),
          session,
        })
      }
      const { home, settings } = homepage(c)
      const cover = images(c, ids, '/', ['background'])[0]
      for (const slug of ['site-settings', 'homepage'] as const) {
        const data =
          slug === 'site-settings'
            ? settings
            : { ...home, cover, images: images(c, ids, '/', ['original']) }
        const row = await db.findGlobal({ slug, req, depth: 0 })
        const current = { ...row } as Fields
        if (
          slug === 'homepage' &&
          current.title === 'Тематические смены лагеря «Водолей»' &&
          !row.updatedAt
        )
          delete current.title
        const patch = additions(current, data, slug)
        if (Object.keys(patch).length) {
          check(slug)
          await db.updateGlobal({ slug, req, depth: 0, data: patch })
        }
      }
    }
    if (apply) await db.db.commitTransaction(transactionID)
    else await db.db.rollbackTransaction(transactionID)
    return { changed, programs: plans.size, people: people.size, warnings }
  } catch (error) {
    await db.db.rollbackTransaction(transactionID)
    throw error
  }
}
