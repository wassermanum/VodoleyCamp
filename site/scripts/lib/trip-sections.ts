import type { Content, OldPage } from './content-source'
import { images, sections, describe } from './content-sections'
import { digest } from './import-state'

// Verified against the archived page layout. After the venue come staff portraits.
// Hash the ordered source files so changed HTML cannot put a coach into a venue gallery.
const layouts: Record<string, [number, number, number, string]> = {
  '/autumn-2026-1smena/': [4, 9, 8, 'f5b96877d1b4c9c9'],
  '/citycamp-2025-3/': [8, 6, 0, '6a65192adc060063'],
  '/leto-2026-yarkie-lyudi/': [10, 4, 8, 'db997a7575f0332d'],
  '/slavyanskaya-saga-2026/': [15, 7, 8, 'e358882435ee87de'],
  '/spring-2026-childrens/': [4, 0, 5, '81b5ac3e168e3529'],
  '/spring-2027/': [0, 4, 8, '7f9077ff08acecbf'],
  '/summer-2026-podrostki/': [17, 4, 8, 'e9b43cef220ce2f2'],
  '/winter-2024/': [8, 0, 5, '4c0379637e47c7de'],
  '/winter2027/': [4, 0, 8, '02d07b14d885fb6b'],
}

export function tripPhotos(c: Content, ids: Map<string, number>) {
  const sha = new Map(c.files.map((f) => [ids.get(f.id), f.sha256]))
  const groups = new Map<string, { images: number[]; gallery: number[]; venue: number[] }>()
  for (const [path, [regular, slides, place, checksum]] of Object.entries(layouts)) {
    const all = images(c, ids, path)
    if (!digest(all.map((id) => sha.get(id))).startsWith(checksum))
      throw Error('Проверьте последовательность фотографий ' + path)
    const end = regular + slides
    // Where the source only has one photo set, reserve a short strip without duplicating frames.
    const split = regular && slides ? regular : Math.max(1, Math.floor(end / 2) - 1)
    groups.set(path, {
      images: all.slice(0, split),
      gallery: all.slice(split, end),
      venue: all.slice(end, end + place),
    })
  }
  return (path: string) => {
    const group = groups.get(path)
    if (!group) throw Error('Неизвестный набор снимков ' + path)
    return group
  }
}

export function venueFields(page: OldPage, gallery: number[]) {
  const groups = [...sections(page).values()]
  if (page.path === '/citycamp-2025-3/')
    return { description: sections(page).get(3)!.slice(10, 12).join('\n\n') }
  const description = groups
    .find((g) => /^Место проведения/i.test(g[0]))
    ?.slice(1)
    .join('\n\n')
  const rows = groups.flat()
  const at = (rx: RegExp) => rows.findIndex((t) => rx.test(t))
  const room = at(/^ПРОЖИВАНИЕ$/i)
  const food = at(/^ПИТАНИЕ$/i)
  const area = at(/^ТЕРРИТОРИЯ БАЗЫ$/i)
  const team = at(/^Наши (вожатые|старейшины|мастера)$/i)
  if (!description || room < 0 || food <= room || area <= food || team <= area)
    throw Error('Проверьте блоки места ' + page.path)
  // The source disagrees on the number of meals at Непецино. Keep only the common facts.
  const meals = rows
    .slice(food + 1, area)
    .join('\n')
    .replace(/^4-х разовое\.\s*/i, '')
  return {
    description,
    lodging: rows.slice(room + 1, food).join('\n'),
    meals,
    grounds: rows.slice(area + 1, team).join('\n'),
    gallery,
  }
}

const clean = (text: string) =>
  text
    .replace(/^[*•]\s*/, '')
    .replace(/[;.]$/, '')
    .trim()
const names: Record<string, string> = {
  анна: 'аня',
  анастасия: 'настя',
  ксения: 'ксюша',
  григорий: 'гриша',
}
function nameKey(title: string) {
  return title
    .toLowerCase()
    .replace(/ё/g, 'е')
    .trim()
    .split(/\s+/)
    .map((t) => names[t] ?? t)
    .sort()
    .join(' ')
}

export const cityCounselor = {
  title: 'Сулоев Влад',
  source: '/citycamp-2025-3/#suloev',
  portrait: 'x590bee46c41d89ff',
}

export function tripTeam(c: Content, p: OldPage, people: Map<string, number>, linked: number[]) {
  const groups = [...sections(p).values()]
  const index = groups.findIndex((g) => /^Наши (вожатые|старейшины|мастера)$/i.test(g[0]))
  const group = groups[index]
  if (!group) throw Error('Не найден раздел команды ' + p.path)
  const members: { name: string; role: string }[] = []
  if (group.length > 1) {
    for (const text of group.slice(1)) {
      if (/^(РУКОВОДИТЕЛЬ|ВОЖАТЫЙ|ВОЖАТАЯ|ОРГАНИЗАТОР)$/i.test(text))
        members.push({ name: '', role: text[0] + text.slice(1).toLowerCase() })
      else if (members.length) members[members.length - 1].name += ' ' + text
    }
  } else {
    for (const lines of groups.slice(index + 1)) {
      const [first, second, role] = lines[0] === 'РУКОВОДИТЕЛЬ' ? lines.slice(1) : lines
      if (/^(Руководитель|Организатор|Наставник|Вожат|Мастер)/i.test(role))
        members.push({ name: first + ' ' + second, role })
    }
  }
  // Old pages omit individual profile links. Match the names on each card, never link order.
  const team = members.map(({ name, role }, i) => {
    const matches = [...c.archive.people, cityCounselor].filter(
      (e) => nameKey(e.title) === nameKey(name),
    )
    const person = matches.length === 1 ? people.get(matches[0].source) : undefined
    if (!person) throw Error('Сверьте состав команды ' + p.path + ' #' + (i + 1))
    return { person, role }
  })
  const ids = new Set(team.map((row) => row.person))
  if (!ids.size || ids.size !== team.length || linked.some((id) => !ids.has(id)))
    throw Error('Проверьте ссылки команды ' + p.path)
  return team
}

export function tripTerms(p: OldPage, previous: ReturnType<typeof describe>) {
  const values = [...sections(p).values()]
  const old = previous.session
  const discounts = values.find((lines) => /^ПРОГРАММА ЛОЯЛЬНОСТИ/i.test(lines[0]))?.slice(1) ?? []
  const sum = discounts.findIndex((t) => /^Скидки суммируются/i.test(t))
  const offers = discounts.slice(0, sum < 0 ? undefined : sum).filter((t) => t.includes('%'))
  const includedItems = (old.included ?? '')
    .split('\n')
    .filter(Boolean)
    .map(clean)
    .map((text) => text.replace(/^В стоимость включен второй завтрак/i, 'Второй завтрак'))
    .map((text) =>
      p.path === '/slavyanskaya-saga-2026/' ? text.replace('по 2-4 человека ', '') : text,
    )
  if (old.transfer) includedItems.push(clean(old.transfer))
  if (previous.conflict) includedItems.push('Питание')
  const day = values.find((g) => /^Один день/.test(g[0]))?.slice(1)
  let schedule = old.schedule
  if (day?.length && day.length % 2 === 0) {
    const events = day.flatMap((time, i) => (i % 2 === 0 ? [{ time, title: day[i + 1] }] : []))
    if (events.every((item) => /^\d{1,2}:\d{2}/.test(item.time)))
      schedule = events
        .sort((a, b) => a.time.localeCompare(b.time, 'ru', { numeric: true }))
        .map((e) => e.time + ' ' + e.title)
        .join('\n')
  }
  const notes =
    p.path === '/autumn-2026-1smena/' ? sections(p).get(4)?.slice(15).join('\n\n') : undefined
  return {
    notes,
    session: {
      includedItems: includedItems.map((text) => ({ text })),
      schedule,
      loyaltyOffers: offers.map((text) => ({ text })),
      discounts: sum === -1 ? undefined : discounts[sum],
    },
  }
}
