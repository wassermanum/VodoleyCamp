import 'dotenv/config'
import { getPayload, type RequiredDataFromCollectionSlug } from 'payload'
import path from 'node:path'
import config from '../src/payload.config'

const dbURL = new URL(process.env.DATABASE_URL || '')
if (
  !['localhost', '127.0.0.1'].includes(dbURL.hostname) ||
  dbURL.pathname !== '/vodoley_design_trial' ||
  process.env.TRIAL_BUILD !== '1' ||
  !process.env.LOCAL_STORAGE_ROOT ||
  !path.isAbsolute(process.env.LOCAL_STORAGE_ROOT) ||
  path.resolve(process.env.LOCAL_STORAGE_ROOT) === process.cwd()
)
  throw Error('Для этой команды нужна отдельная локальная база vodoley_design_trial.')
const payload = await getPayload({ config })
const tx = await payload.db.beginTransaction()
if (!tx) throw Error('Не удалось начать транзакцию.')
const req = { transactionID: tx }
const stock = [
  ['forest', '1441974231531-c6227db76b6e', 'Солнечный свет на лесной тропинке'],
  ['tents', '1475483768296-6163e08872a1', 'Компания у вечернего костра'],
  ['friends', '1529156069898-49953e39b3ac', 'Друзья на смотровой площадке'],
  ['trail', '1551632811-561732d1e306', 'Путешественники с рюкзаками на тропе'],
  ['lake', '1470770841072-f978cf4d019e', 'Маленький дом на берегу озера'],
  ['notebook', '1455390582262-044cdead277a', 'Перо и строки в тетради'],
  ['camera', '1516035069371-29a1b244cc32', 'Объективы перед началом съёмки'],
] as const
const guides = [
  {
    slug: 'sobrat-ryukzak',
    title: 'Что положить в рюкзак',
    parts: [
      [
        'Соберите вещи вместе',
        'Пусть ребёнок сам выберет удобную футболку, сложит носки и запомнит, где лежат сменные вещи. Небольшие подписанные мешочки помогут найти нужное в первый день.',
      ],
      [
        'Для улицы и мастерской',
        'Положите разношенную обувь, тёплый слой и одежду, которую легко отстирать после творческой мастерской. Перед отъездом сверьтесь с погодой и письмом организатора вашей смены.',
      ],
      [
        'Оставьте немного места',
        'Личная кружка, блокнот и карандаш пригодятся в дороге. Оставьте свободный карман для поделки, открытки или записки от новых друзей.',
      ],
    ],
  },
  {
    slug: 'pervaya-poezdka',
    title: 'Если это первая смена',
    parts: [
      [
        'Начните с интереса',
        'Посмотрите программу вместе. Какое занятие хочется попробовать первым? Выбранная самим ребёнком мастерская даёт понятную точку опоры в незнакомом месте.',
      ],
      [
        'Проиграйте первый день',
        'Обсудите дорогу, знакомство с группой и распаковку вещей. Договоритесь, к кому ребёнок обратится, если понадобится помощь или захочется рассказать о чём-то важном.',
      ],
      [
        'Договоритесь о связи',
        'Перед поездкой уточните у организатора правила связи конкретного заезда. Ребёнку проще ждать звонка, когда он заранее знает, когда вы поговорите.',
      ],
    ],
  },
  {
    slug: 'pered-otezdom',
    title: 'Накануне отъезда',
    parts: [
      [
        'Проверьте письмо о заезде',
        'Время сбора, точный адрес и контакт сопровождающего берите из последнего письма организаторов. Сохраните его в телефоне, чтобы открыть в дороге.',
      ],
      [
        'Подготовьте ручную кладь',
        'Оставьте под рукой воду, салфетки и нужные в пути вещи. На багаж прикрепите бирку, по которой ребёнок легко узнает свою сумку.',
      ],
    ],
  },
]
function body(parts: string[][]) {
  const base = { version: 1, direction: 'ltr' as const, format: '' as const, indent: 0 }
  return {
    root: {
      ...base,
      type: 'root',
      children: parts.flatMap(([heading, text]) =>
        [
          [heading, 'heading'],
          [text, 'paragraph'],
        ].map(([value, type]) => ({
          ...base,
          type,
          ...(type === 'heading' ? { tag: 'h2' } : {}),
          children: [
            {
              type: 'text',
              version: 1,
              text: value,
              format: 0,
              style: '',
              mode: 'normal',
              detail: 0,
            },
          ],
        })),
      ),
    },
  }
}
type SeedCollection = 'programs' | 'albums' | 'pages'
async function put<C extends SeedCollection>(
  collection: C,
  slug: string,
  data: RequiredDataFromCollectionSlug<C>,
) {
  const old = (
    await payload.find({ collection, where: { slug: { equals: slug } }, depth: 0, limit: 1, req })
  ).docs[0]
  if (old)
    return (
      await payload.update({ collection: collection as SeedCollection, id: old.id, data, req })
    ).id
  return (await payload.create({ collection, data, req })).id
}
try {
  const photos: Record<string, number> = {}
  for (const [name, id, alt] of stock) {
    const source = 'https://images.unsplash.com/photo-' + id
    const old = (
      await payload.find({
        collection: 'media',
        where: { source: { equals: source } },
        limit: 1,
        req,
      })
    ).docs[0]
    photos[name] =
      old?.id ??
      (
        await payload.create({
          collection: 'media',
          req,
          filePath: path.resolve('scripts/trial-photos/' + name + '.webp'),
          data: {
            alt,
            source,
            kind: 'photo',
            approved: true,
            approvalBasis: 'Стоковая иллюстрация пробного макета. Unsplash.',
          },
        })
      ).id
  }
  const hogwarts = (
    await payload.find({
      collection: 'programs',
      where: { slug: { equals: 'puteshestvie-v-hogvarts' } },
      req,
    })
  ).docs[0]
  if (!hogwarts) throw Error('Сначала выполните import:pilot.')
  await payload.update({
    collection: 'programs',
    id: hogwarts.id,
    req,
    data: {
      _status: 'published',
      themeKey: 'wizard-school',
      legend:
        'Представьте, что вместе с обычной почтой пришёл конверт с восковой печатью. Внутри приглашение в школу волшебства. В первый вечер участники знакомятся с факультетами, выбирают себе роли и начинают распутывать историю, которая продлится всю смену.',
      activities: [
        {
          title: 'Распределение',
          description: 'Придумываем имя, герб и традиции своего факультета.',
        },
        {
          title: 'Квиддич',
          description: 'Разучиваем правила командной игры и встречаемся на турнире.',
        },
        {
          title: 'Мастерская чар',
          description: 'Собираем волшебную палочку и ведём собственную тетрадь заклинаний.',
        },
      ],
    },
  })
  const pilot = (
    await payload.find({
      collection: 'sessions',
      where: { program: { equals: hogwarts.id } },
      depth: 0,
      req,
    })
  ).docs[0]
  if(!pilot?.venue) throw Error('У пробной смены нет места проведения.')
  const venue = typeof pilot.venue === 'number' ? pilot.venue : pilot.venue.id
  const ideas = [
    {
      slug: 'lesnaya-razvedka',
      title: 'Лесная разведка',
      summary: 'Тропы, карты и маленькие открытия под открытым небом.',
      legend:
        'Лес становится большой картой. Участники собирают наблюдения, отмечают тропы и к концу смены готовят свой маршрут для соседней команды.',
      cover: 'forest',
      activities: [
        {
          title: 'Полевой блокнот',
          description: 'Зарисовываем листья и отмечаем находки на карте.',
        },
        { title: 'Маршрут дня', description: 'Читаем условные знаки и ищем ориентиры вместе.' },
      ],
      start: '2027-06-14',
      end: '2027-06-20',
      season: 'summer' as const,
      album: 'По лесным тропам',
      files: ['forest', 'trail', 'lake', 'notebook', 'friends'],
    },
    {
      slug: 'kino-pod-zvezdami',
      title: 'Кино под звёздами',
      summary: 'Короткометражка от первой идеи до вечерней премьеры.',
      legend:
        'У маленькой съёмочной группы всего несколько дней, чтобы превратить идею в фильм. Каждый пробует себя по обе стороны камеры, а финальным вечером команды собираются на общий показ.',
      cover: 'tents',
      activities: [
        {
          title: 'Раскадровка',
          description: 'Превращаем короткую историю в последовательность кадров.',
        },
        { title: 'Тихий дубль', description: 'Пробуем записать звуки леса и диалоги для фильма.' },
      ],
      start: '2027-08-09',
      end: '2027-08-15',
      season: 'summer' as const,
      album: 'Вечера у огня',
      files: ['camera', 'friends', 'tents', 'notebook', 'lake'],
    },
  ]
  for (const idea of ideas) {
    const program = await put('programs', idea.slug, {
      slug: idea.slug,
      title: idea.title,
      summary: idea.summary,
      legend: idea.legend,
      activities: idea.activities,
      cover: photos[idea.cover],
      themeKey: idea.slug === 'kino-pod-zvezdami' ? 'cinema' : 'default',
      _status: 'published',
    })
    const old = (
      await payload.find({
        collection: 'sessions',
        where: { program: { equals: program } },
        limit: 1,
        req,
      })
    ).docs[0]
    if (!old)
      await payload.create({
        collection: 'sessions',
        req,
        data: {
          program,
          venue,
          timeZone: 'Europe/Moscow',
          startDay: idea.start,
          endDay: idea.end,
          season: idea.season,
          minAge: 9,
          maxAge: 15,
          enrollment: 'announced',
          _status: 'published',
          accommodation:
            'Демонстрационный заезд для примерки дизайна. Даты и условия приведены как пример.',
          transfer: 'Детали проезда появятся после подтверждения реального заезда.',
        },
      })
    await put('albums', idea.slug, {
      slug: idea.slug,
      title: idea.album,
      year: 2026,
      program,
      cover: photos[idea.files[0]],
      description: 'Подборка стоковых кадров для пробной версии сайта.',
      photos: idea.files.map((f) => ({
        file: photos[f],
        caption: stock.find((row) => row[0] === f)?.[2],
      })),
      _status: 'published',
    })
  }
  const archive = (
    await payload.find({ collection: 'albums', where: { slug: { equals: 'hogwarts-2024' } }, req })
  ).docs[0]
  await payload.update({
    collection: 'albums',
    id: archive.id,
    req,
    data: {
      cover: photos.forest,
      description:
        'Для примерки альбома здесь размещены стоковые кадры. Оригинальные фотографии осенней смены 2024 года открываются по ссылке на архив лагеря.',
      photos: ['notebook', 'forest', 'tents', 'friends', 'lake'].map((f) => ({
        file: photos[f],
        caption: stock.find((row) => row[0] === f)?.[2],
      })),
      _status: 'published',
    },
  })
  for (const g of guides)
    await put('pages', g.slug, {
      section:'parents',slug: g.slug,
      title: g.title,
      body: body(g.parts),
      _status: 'published',
    })
  await payload.updateGlobal({
    slug: 'homepage',
    req,
    data: {
      title: 'Каникулы с историей',
      intro:
        'Ролевые игры, творческие мастерские и вечера у костра. Каждая смена «Водолея» — новое приключение со своими героями.',
    },
  })
  await payload.updateGlobal({
    slug: 'site-settings',
    req,
    data: { links: [{ label: 'Действующий сайт лагеря', url: 'https://vodoleycamp.ru/' }] },
  })
  await payload.db.commitTransaction(tx)
  console.log('Готовы три программы, три альбома и три памятки.')
} catch (error) {
  await payload.db.rollbackTransaction(tx)
  throw error
} finally {
  await payload.destroy()
}
