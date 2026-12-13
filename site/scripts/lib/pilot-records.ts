import type { RequiredDataFromCollectionSlug } from 'payload'
export type Imported = 'programs' | 'sessions' | 'venues' | 'albums'
export async function pilotRecords(
  save: <C extends Imported>(
    collection: C,
    importKey: string,
    data: RequiredDataFromCollectionSlug<C>,
  ) => Promise<number>,
) {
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

  return { program, venue, session, album }
}
