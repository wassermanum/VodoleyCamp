import type { Content, OldPage } from './content-source'
import { season } from './archive-input'

const extras = [
  {
    path: '/citycamp-2025-3/',
    slug: 'krugosvetka',
    title: 'Кругосветка',
    start: '2025-06-30',
    end: '2025-07-11',
    max: 14,
    price: 29000,
    venue: 'Лианозовский театр',
    locality: 'Москва, ул. Абрамцевская, д. 9, к. 1',
  },
  {
    path: '/spring-2026-childrens/',
    slug: 'korotkometrazhka',
    title: 'Короткометражка',
    start: '2026-03-22',
    end: '2026-03-26',
    max: 16,
    price: 27000,
    venue: 'Образовательный центр «Команда»',
    locality: 'Московская область, посёлок гидроузла им. Куйбышева',
  },
  {
    path: '/winter-2024/',
    slug: 'malenkiy-princ',
    title: 'Рождество с Маленьким Принцем',
    start: '2024-01-02',
    end: '2024-01-07',
    max: 16,
    price: 25500,
    venue: 'Образовательный центр «Команда»',
    locality: 'Московская область, посёлок гидроузла им. Куйбышева',
  },
]

export function archivedTrip(p: OldPage) {
  const x = extras.find((e) => e.path === p.path)
  if (!x) return
  const compact = p.text.replace(/\s/g, '')
  const dates: Record<string, string> = {
    krugosvetka: '30июняпо11июля',
    korotkometrazhka: '22марта—26марта',
    'malenkiy-princ': '2января—7января',
  }
  if (
    !compact.includes(String(x.price) + 'руб') ||
    !compact.includes('от7до' + x.max + 'лет') ||
    !compact.includes(dates[x.slug]) ||
    !p.title.includes(x.start.slice(0, 4)) ||
    !(x.max === 14 ? /Лианозовского Театра/i : /центра Команда/i).test(p.text)
  )
    throw Error('Повторно проверьте условия ' + x.path)
  return {
    ...x,
    dates: {
      startDay: x.start,
      endDay: x.end,
      season: season(x.start),
      minAge: 7,
      maxAge: x.max,
      price: x.price,
    },
  }
}

export function sections(page: OldPage) {
  const result = new Map<number, string[]>()
  for (const b of page.blocks) {
    const text = b.text.trim()
    if (
      !text ||
      /^(Image:|\[Input|Подробнее$|ЗАБРОНИРОВАТЬ|УЗНАТЬ БОЛЬШЕ|ВЕРНУТЬСЯ|Подробности$)/i.test(text)
    )
      continue
    if (!result.has(b.section)) result.set(b.section, [])
    result.get(b.section)!.push(text.replace(/^\*\s+/, ''))
  }
  return result
}
export function images(
  c: Content,
  ids: Map<string, number>,
  source: string,
  roles = ['original', 'image', 'slider'],
) {
  const seen = new Set<number>()
  for (const p of c.placements) {
    if (!p.body || p.page !== source || !roles.includes(p.role)) continue
    const file = c.assets.get(p.asset)
    if (
      !file ||
      !['photos', 'illustrations', 'covers'].includes(file.group) ||
      /qrcod|qr-code|insert-foto-smena/i.test(file.url)
    )
      continue
    const id = ids.get(p.asset)
    if (!id) throw Error('Не найдена иллюстрация ' + p.asset)
    seen.add(id)
  }
  return [...seen]
}
const descriptions: Record<string, number> = {
  '/autumn-2026-1smena/': 4,
  '/winter2027/': 5,
  '/spring-2027/': 4,
  '/winter-2024/': 4,
  '/spring-2026-childrens/': 5,
  '/citycamp-2025-3/': 3,
  '/leto-2026-yarkie-lyudi/': 6,
  '/summer-2026-podrostki/': 6,
  '/slavyanskaya-saga-2026/': 6,
}
export function describe(page: OldPage) {
  const groups = sections(page)
  const values = [...groups.values()]
  const locate = (pattern: RegExp) => values.find((s) => pattern.test(s[0])) ?? []
  const city = page.path === '/citycamp-2025-3/'
  const intro = groups.get(descriptions[page.path])
  if (!intro) throw Error('Нет описания ' + page.path)
  const summer = descriptions[page.path] === 6
  const story = city ? intro.slice(1, 3) : intro.slice(summer ? 1 : 2)
  const split = story.findIndex((t) => /^что нас жд[её]т|^что жд[её]т участник/i.test(t))
  const about = (split < 0 ? story : story.slice(0, split)).filter(
    (t) => !/^как это было|^в продаже|^осталось|^записаться/i.test(t),
  )
  const activities = (
    city
      ? locate(/^В программе/).slice(1)
      : split >= 0
        ? story.slice(split + 1)
        : (groups.get(descriptions[page.path] + 1) ?? [])
  )
    .filter(
      (t) =>
        t.length < 145 &&
        !/^важно|^место проведения|^проживание|^в программе|^о проекте|^подробнее/i.test(t),
    )
    .map((title) => ({ title: title.replace(/[;.]$/, '') }))
  const terms = values.find((lines) => lines.some((t) => /^В стоимость входит/i.test(t))) ?? []
  const items = terms.slice(terms.findIndex((t) => /^В стоимость входит/i.test(t)) + 1)
  const room = locate(/^ПРОЖИВАНИЕ/i)
  const residence = locate(/^Место проведения/i)
  const food = locate(/^ПИТАНИЕ/i)[1] ?? room[room.findIndex((t) => /^ПИТАНИЕ$/i.test(t)) + 1]
  const conflict = items.some((t) => /пятиразовое/i.test(t)) && /^4[- ]/i.test(food ?? '')
  const qa = locate(/^Часто задаваемые/).slice(1)
  const questions = qa.flatMap((question, i) =>
    question.endsWith('?') && qa[i + 1] && !qa[i + 1].endsWith('?')
      ? [{ question, answer: qa[i + 1] }]
      : [],
  )
  const day = city
    ? (groups.get(2) ?? []).filter((t) => /^\d{1,2}[.:]\d\d/.test(t))
    : locate(/^Один день/).slice(1)
  const included = city
    ? intro.find((t) => /^В стоимость включен/.test(t))
    : items
        .filter(
          (t) =>
            !/(трансфер|лояльности|забронировать)/i.test(t) && !(conflict && /питание/i.test(t)),
        )
        .join('\n')
  return {
    program: { legend: about.join('\n\n'), activities },
    session: {
      included,
      transfer: items.find((t) => /трансфер/i.test(t))?.replace(/;$/, ''),
      accommodation: city
        ? intro.slice(10, 12).join('\n')
        : [residence[1], room[1], !conflict && food !== room[0] ? food : null]
            .filter(Boolean)
            .join('\n\n'),
      schedule: day.join('\n'),
      preparation: locate(/^Подготовка/)
        .slice(1)
        .join('\n'),
      questions,
    },
    conflict,
  }
}

export function homepage(c: Content) {
  const home = sections(c.byPath.get('/')!)
  const points = home.get(4)!.slice(1)
  const highlights = [0, 2, 4, 6].map((i) => ({ title: points[i], description: points[i + 1] }))
  const [title, intro] = home.get(1)!
  const body = c.contacts.body.split(/\n+/)
  const phones = body.filter((line) => /^\+7\(/.test(line)).map((t) => t.replace(/[,\.]$/, ''))
  const address = body.slice(body.indexOf('АДРЕС') + 1, body.indexOf('ТЕЛЕФОН')).join(' ')
  const email = body.find((t) => t.includes('@'))
  if (!email || !address || phones.length !== 2) throw Error('Проверьте контакты')
  const links = c.links
    .filter((l) => l.path === '/contact/' && /^https:\/\/wa\.me\/\d+$/.test(l.href))
    .map((l) => ({ url: l.href, label: 'WhatsApp' }))
  return {
    home: {
      title: title.replace(/,$/, ''),
      intro: intro[0].toUpperCase() + intro.slice(1),
      about: home.get(8)!.slice(1).join('\n\n'),
      highlights,
    },
    settings: {
      email,
      address,
      phone: phones[0],
      contacts: [{ label: 'Дополнительный телефон', phone: phones[1] }],
      links,
    },
  }
}
