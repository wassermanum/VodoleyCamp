// Run after the archive import and migrations. No source archive or file writes needed.
// pnpm exec tsx scripts/prepare-projects.ts [--apply]
import 'dotenv/config'
import { getPayload, type Payload, type Where } from 'payload'
import type { Course, Homepage, Session } from '../src/payload-types'
import { courseSchedule } from './lib/archive-input'
import { digest, importState, requireLocalDatabase } from './lib/import-state'

const city = [
  {
    slug: 'krugosvetka',
    title: 'Городской проект «Кругосветка»',
    body: 'Каждый день мы знакомимся с новой страной, её историей, природой и культурой. В программе — квесты на свежем воздухе, творческие мастерские, выступления на сцене и настольные игры.',
    sortOrder: 10,
  },
  {
    slug: 'yunyy-inzhener',
    title: 'Городской проект «Юный инженер»',
    body: 'Скоро расскажем о программе городского проекта и условиях участия.',
    sortOrder: 20,
  },
]
const summer = [
  ['slavyanskaya-saga', 'Славянская сага'],
  ['yarkie-lyudi', 'Яркие люди'],
  ['struny-mira', 'Струны мира'],
] as const

const projectCopy = (body: string) => body.replaceAll('городского лагеря', 'городского проекта')

// Only restructure the three original, unedited WordPress articles. Keep the
// certificate, discounts and contact details that have no separate course field.
function courseEdits(row: Course, sortOrder: number) {
  const { title, slug, body } = row
  const source = { title, slug, body, ...courseSchedule(body), _status: 'draft' }
  if (row.sortOrder) {
    if (row._status === 'draft' && projectCopy(body) !== body) return { body: projectCopy(body) }
    return
  }
  if (importState(row, source) !== 'unchanged') return
  const lines = body.split(/\n{2,}/)
  const details = lines.indexOf('Где и когда?')
  if (details < 0 || !row.groups?.length || !row.fee) throw Error('Проверьте курс ' + slug)
  const list = (start: number, end: number) =>
    lines
      .slice(start, end)
      .map((text) => '• ' + text)
      .join('\n')
  const teachers = slug === 'shkola-vozhatyh'
  let paragraphs: string[]
  if (teachers) {
    paragraphs = [
      lines[1].replace(/^Ты старше 14 лет\? /, ''),
      ...lines.slice(2, details),
      ...lines.slice(lines.indexOf(row.fee) + 1),
    ]
  } else if (slug === 'master-school') {
    paragraphs = [
      ...lines.slice(5, 9),
      list(9, 14),
      lines[14],
      list(15, 20),
      lines[20],
      list(21, 27),
      lines[27],
      list(28, details),
      lines[details + 1].replace(/^Занятия проходят с октября по апрель\. /, ''),
      lines.at(-1)!,
    ]
  } else {
    paragraphs = [...lines.slice(1, 5), list(5, 12), ...lines.slice(12, details), lines.at(-1)!]
  }
  return {
    title: title.replace(/ \(от 13 до 17 лет\)$/, ''),
    body: projectCopy(paragraphs.join('\n\n'))
      .replace('от утренней заряди', 'от утренней зарядки')
      .replace('знания и навыки;', 'знания и навыки.')
      .replace('Огонек –', '«Огонёк» —')
      .replace('свои чувства\n', 'свои чувства.\n'),
    sortOrder,
    groups: row.groups.map((group) => ({
      ...group,
      ages: teachers ? group.ages : '13–17 лет',
      schedule: group.schedule.replace(/(\d{2})\.(\d{2})/g, '$1:$2').replace(/\s*[-—]\s*/, '–'),
    })),
    fee: teachers ? '5 500 ₽ за 4 занятия в месяц' : '5 000 ₽ за 4 занятия',
  }
}

function homeEdits(home: Homepage) {
  const patch: Partial<Homepage> = {}
  if (
    (home.title === 'Детские выезды' &&
      home.intro ===
        'Тематические смены на школьных каникулах для детей и подростков от 7 до 17 лет.') ||
    (home.title === 'Детские проекты' &&
      home.intro ===
        'Городские лагеря, занятия и выездные смены на каникулах для детей и подростков.')
  ) {
    patch.title = 'Детский отдых'
    patch.intro = 'Городские проекты, занятия и выездные смены на каникулах для детей и подростков.'
  }
  const meals = home.highlights?.find(
    (h) =>
      h.title === 'Проживание и питание' &&
      h.description ===
        'Все пансионаты расположены в экологически чистых районах. Питание 4-х разовое.',
  )
  if (meals)
    patch.highlights = home.highlights?.map((h) =>
      h !== meals
        ? h
        : {
            ...h,
            description:
              'Условия проживания и питания указаны на странице каждого выездного проекта.',
          },
    )
  return patch
}

// Keep the shared venue and the conditions printed on earlier trips intact.
function terms(row: Session) {
  const transfer = 'Трансфер из Москвы и обратно'
  const items = row.includedItems
  if (row.transfer !== transfer || row.meals || !items?.length) return
  const rooms = [
    'Проживание',
    'Проживание по 2-4 человека в номере с удобствами в номере или на блок',
  ]
  if (!items.some((i) => rooms.includes(i.text)) || !items.some((i) => i.text === 'Питание')) return
  return {
    transfer: 'Москва (ул. Абрамцевская, д. 9, к. 1, Лианозовский театр) — Непецино и обратно',
    meals: 'Завтрак, обед и ужин — по меню. На полдник — фрукт, на сонник — булочка и чай.',
    includedItems: items.map((item) => {
      if (rooms.includes(item.text))
        return { ...item, text: 'Проживание в номере на 2–4 человека с удобствами' }
      if (item.text === 'Питание') return { ...item, text: 'Пятиразовое питание' }
      if (item.text === transfer) return { ...item, text: 'Трансфер' }
      return item
    }),
  }
}

async function prepare(db: Payload, apply: boolean) {
  const tx = await db.db.beginTransaction({ isolationLevel: 'serializable' })
  if (tx == null) throw Error('Нет транзакции')
  const req = { transactionID: tx }
  const options = { req, depth: 0, draft: true } as const
  const changes: string[] = []
  function change(label: string) {
    changes.push(label)
    return apply
  }
  async function one<C extends 'programs' | 'sessions' | 'courses'>(collection: C, where: Where) {
    const result = await db.find({ ...options, collection, where, limit: 2 })
    if (result.totalDocs > 1) throw Error('Неоднозначная запись ' + collection)
    return result.docs[0]
  }
  async function program(slug: string) {
    const item = await one('programs', { importKey: { equals: 'legacy:program:' + slug } })
    if (!item || item.slug !== slug || item.archived) throw Error('Проверьте программу ' + slug)
    return item
  }
  try {
    for (const [slug, edition] of summer) {
      const { id } = await program(slug)
      const importKey = 'projects:summer-2027:' + slug
      const existing = await one('sessions', {
        or: [
          { importKey: { equals: importKey } },
          {
            and: [
              { program: { equals: id } },
              {
                or: [
                  { plannedYear: { equals: 2027 }, season: { equals: 'summer' } },
                  { startDay: { greater_than_equal: '2027-06-01', less_than: '2027-09-01' } },
                ],
              },
            ],
          },
        ],
      })
      if (existing || !change(importKey)) continue
      const data = {
        program: id,
        edition,
        plannedYear: 2027,
        season: 'summer',
        sessionTheme: 'summer',
        enrollment: 'announced',
        timeZone: 'Europe/Moscow',
        loyaltyEnabled: true,
        loyaltyOffers: [{ text: 'Скидка 5% на каждую последующую смену летнего сезона.' }],
      } as const
      await db.create({
        ...options,
        collection: 'sessions',
        data: {
          ...data,
          loyaltyOffers: [...data.loyaltyOffers],
          importKey,
          importDigest: digest(data),
          _status: 'draft',
        },
      })
    }
    for (const data of city) {
      const importKey = 'projects:city:' + data.slug
      const existing = await one('courses', {
        or: [
          { importKey: { equals: importKey } },
          { slug: { equals: data.slug } },
          { title: { equals: data.title } },
        ],
      })
      if (!existing && change(importKey))
        await db.create({
          ...options,
          collection: 'courses',
          data: { ...data, importKey, importDigest: digest(data), _status: 'draft' },
        })
      if (
        existing?.importKey === importKey &&
        existing._status === 'draft' &&
        importState(existing, data) === 'changed' &&
        change(importKey)
      )
        await db.update({
          ...options,
          collection: 'courses',
          id: existing.id,
          data: {
            title: data.title,
            body: data.body,
            importDigest: digest(data),
            _status: 'draft',
          },
        })
    }
    for (const [key, order] of [
      ['wp-6143', 30],
      ['wp-11664', 40],
      ['wp-15291', 50],
    ] as const) {
      const row = await one('courses', { importKey: { equals: 'legacy:courses:' + key } })
      if (!row) throw Error('Нет исходного курса ' + key)
      const patch = courseEdits(row, order)
      if (patch && change(row.slug))
        await db.update({
          ...options,
          collection: 'courses',
          id: row.id,
          data: { ...patch, _status: 'draft' },
        })
    }
    const winter = await program('hraniteli-snov')
    const spring = await program('strana-chudes')
    if (
      winter._status === 'draft' &&
      winter.legend ===
        'Ребят ждут рождественские мастер-классы, волшебные игры и квесты, командные испытания, творческие задания, дискотеки, вечерние мероприятия, огоньки и много-много чудес.' &&
      winter.activities?.length &&
      change(winter.slug)
    ) {
      const more = [
        'Командные испытания',
        'Творческие задания',
        'Дискотеки',
        'Вечерние мероприятия и огоньки',
      ].filter((title) => !winter.activities?.some((item) => item.title === title))
      await db.update({
        ...options,
        collection: 'programs',
        id: winter.id,
        data: {
          _status: 'draft',
          legend: null,
          activities: [...winter.activities, ...more.map((title) => ({ title }))],
        },
      })
    }
    const venues = await db.find({
      collection: 'venues',
      req,
      depth: 0,
      where: { importKey: { equals: 'vodoleycamp:venue:nepetsino' } },
    })
    if (venues.totalDocs !== 1) throw Error('Не найдена база «Непецино»')
    for (const [key, plan, day] of [
      ['wp-15935', winter, '2027-01-04'],
      ['wp-16063', spring, '2027-03-28'],
    ] as const) {
      const row = await one('sessions', { importKey: { equals: 'legacy:sessions:' + key } })
      if (
        !row ||
        row.startDay !== day ||
        row.venue !== venues.docs[0].id ||
        row.program !== plan.id
      )
        throw Error('Проверьте даты и базу проекта ' + plan.title)
      const patch = terms(row)
      if (!patch || !change(key)) continue
      const published = () =>
        db.findByID({ collection: 'sessions', id: row.id, req, draft: false, depth: 0 })
      const before = await published()
      await db.update({
        ...options,
        collection: 'sessions',
        id: row.id,
        data: { ...patch, _status: 'draft' },
      })
      if (before._status === 'published' && digest(before) !== digest(await published()))
        throw Error('Изменилась опубликованная версия ' + key)
    }
    const patch = homeEdits(await db.findGlobal({ slug: 'homepage', req, depth: 0 }))
    if (Object.keys(patch).length && change('homepage'))
      await db.updateGlobal({ slug: 'homepage', req, depth: 0, data: patch })
    if (apply) await db.db.commitTransaction(tx)
    else await db.db.rollbackTransaction(tx)
    console.log({ apply, count: changes.length, changes })
  } catch (error) {
    await db.db.rollbackTransaction(tx)
    throw error
  }
}

const [mode = '--plan', ...extra] = process.argv.slice(2)
if (!['--plan', '--apply'].includes(mode) || extra.length) throw Error('Укажите --plan или --apply')
const target = requireLocalDatabase(process.env.DATABASE_URL)
if (
  !/^\/(?:vodoley_content_staging|[a-zA-Z0-9_]+_test)$/.test(target.pathname) ||
  process.env.SITE_MODE !== 'staging' ||
  process.env.TRIAL_BUILD === '1'
)
  throw Error('Только для локального стенда «Водолея» или его тестовой копии.')
const config = (await import('../src/payload.config')).default
const db = await getPayload({ config })
try {
  const lock = await db.db.pool.connect()
  try {
    const { rows } = await lock.query(
      "select current_database() as name, pg_try_advisory_lock(hashtext('vodoley.photo-import')) as ok",
    )
    if (rows[0].name !== target.pathname.slice(1) || !rows[0].ok)
      throw Error('Проверьте базу и другие запущенные импорты.')
    await prepare(db, mode === '--apply')
  } finally {
    lock.release(true)
  }
} finally {
  await db.destroy()
}
