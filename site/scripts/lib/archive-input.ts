import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { digest } from './import-state'
import { isCalendarDay } from '../../src/lib/content/calendar'

export type Entry = {
  source: string
  title: string
  body?: string
  importKey: string
  category?: string[]
  publishedAt?: string
  sortOrder?: number
  inTeamList?: boolean
  year?: string
  fooId?: number
  count?: number
  coverAsset?: string
  assets?: string[]
  links?: { href: string }[]
  offer?: { start: string; end: string; minAge: number; maxAge: number; rub: number }
}
export const files = [
  'news',
  'courses',
  'people',
  'pages',
  'reviews',
  'venues',
  'sessions',
  'albums',
] as const
export type Archive = Record<(typeof files)[number], Entry[]>
type InventoryPage = { kind: string; wp?: number; fooId?: number; reviewIds?: number[] }
const pageKinds: Record<string, keyof Archive> = {
  article: 'news',
  profile: 'people',
  course: 'courses',
  session: 'sessions',
  album: 'albums',
  guide: 'pages',
  loyalty: 'pages',
  season: 'pages',
  about: 'pages',
  jobs: 'pages',
  payments: 'pages',
  contract: 'pages',
  privacy: 'pages',
}

export function verifyCoverage(
  archive: Archive,
  pages: Record<string, InventoryPage>,
  counts: Record<string, number>,
) {
  const expected = new Map<string, string>()
  for (const [source, p] of Object.entries(pages)) {
    const target = pageKinds[p.kind]
    if (target)
      expected.set(
        target === 'albums' ? 'legacy:album:' + p.fooId : 'legacy:' + target + ':wp-' + p.wp,
        source,
      )
    if (p.kind === 'reviews')
      for (const id of p.reviewIds ?? []) expected.set('legacy:review:' + id, source)
  }
  for (const name of files) {
    if (archive[name].length !== counts[name]) throw Error('Неполный раздел ' + name)
    for (const row of archive[name]) {
      if (name === 'venues') {
        if (!/^legacy:venue:[a-f0-9]+$/.test(row.importKey) || pages[row.source]?.kind !== 'venues')
          throw Error('Проверьте источник площадки')
        continue
      }
      const group = name === 'albums' ? 'album' : name === 'reviews' ? 'review' : name
      if (
        !row.importKey.startsWith('legacy:' + group + ':') ||
        expected.get(row.importKey) !== row.source ||
        (name === 'albums' && row.fooId !== pages[row.source].fooId)
      )
        throw Error('Несоответствие ключа и источника ' + row.importKey)
      expected.delete(row.importKey)
    }
  }
  if (expected.size) throw Error('Нет записи для ' + expected.keys().next().value)
}

// Only plain editorial exports are accepted. No image, document, player or external URL is opened.
export async function readArchive(dir: string) {
  const result = {} as Archive
  const seen = new Set<string>()
  for (const name of files) {
    const text = await readFile(path.resolve(dir, 'data', 'drafts', name + '.jsonl'), 'utf8')
    result[name] = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line, i) => {
        const { importKey, importDigest, _status, ...fields } = JSON.parse(line)
        if (
          typeof importKey !== 'string' ||
          !/^legacy:[a-z0-9:-]+$/.test(importKey) ||
          seen.has(importKey) ||
          _status !== 'draft' ||
          digest(fields) !== importDigest ||
          typeof fields.title !== 'string' ||
          !fields.title.trim() ||
          typeof fields.source !== 'string' ||
          !/^\/[^/]/.test(fields.source) ||
          (name !== 'albums' && typeof fields.body !== 'string')
        ) {
          throw new Error('Проверьте структуру, ключ и контрольную сумму ' + name + ' №' + (i + 1))
        }
        if (name === 'news' && !Number.isFinite(Date.parse(fields.publishedAt)))
          throw Error('Нет даты ' + importKey)
        if (name === 'albums' && (!Number.isInteger(fields.fooId) || !/^20\d\d$/.test(fields.year)))
          throw Error('Не указан год или ID альбома ' + importKey)
        const o = fields.offer
        if (
          o &&
          (!isCalendarDay(o.start) ||
            !isCalendarDay(o.end) ||
            o.start > o.end ||
            ![o.minAge, o.maxAge, o.rub].every((v) => Number.isSafeInteger(v) && v >= 0) ||
            o.minAge > o.maxAge)
        )
          throw Error('Ошибка условий заезда ' + importKey)
        seen.add(importKey)
        return { ...fields, importKey }
      })
    if (!result[name].length) throw Error('Пустой раздел ' + name)
  }
  const inventory = JSON.parse(await readFile(path.resolve(dir, 'source/inventory.json'), 'utf8'))
  const coverage = JSON.parse(await readFile(path.resolve(dir, 'reports/coverage.json'), 'utf8'))
  verifyCoverage(result, inventory.pages, coverage.drafts)
  return result
}
const translit: Record<string, string> = Object.fromEntries(
  [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'].map((l, i) => [
    l,
    'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ')[i],
  ]),
)
export function slug(row: Entry) {
  const last = row.source.split('/').filter(Boolean).at(-1) ?? ''
  const stem = last
    .toLowerCase()
    .replace(/[а-яё]/g, (l) => translit[l])
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 68)
    .replace(/^-|-$/g, '')
  return stem && stem === last ? stem : (stem || 'entry') + '-' + row.importKey.split(':').at(-1)
}
export function pageSection(source: string) {
  if (['/o-nas/', '/vakansii/'].includes(source)) return 'about'
  if (['/privacy/', '/dogovor/', '/payments/'].includes(source)) return 'info'
  return 'parents'
}
export function lexical(text: string) {
  const children = text
    .trim()
    .split(/\n{2,}/)
    .map((line) => ({
      type: 'paragraph',
      direction: 'ltr' as const,
      format: '' as const,
      indent: 0,
      version: 1,
      children: line
        .split('\n')
        .flatMap((text, i) => [
          ...(i ? [{ type: 'linebreak', version: 1 }] : []),
          { type: 'text', version: 1, detail: 0, format: 0, mode: 'normal', style: '', text },
        ]),
    }))
  return {
    root: {
      type: 'root' as const,
      version: 1,
      format: '' as const,
      indent: 0,
      direction: 'ltr' as const,
      children,
    },
  }
}
export function courseSchedule(text: string) {
  const lines = text.split(/\n+/).map((s) => s.trim())
  const location = lines.find((s) => /Абрамцевская/i.test(s))?.replace(/^Адрес проведения:\s*/i, '')
  const fee = lines.find((s) => /^Стоимость абонемента/i.test(s))
  const period = /с октября по апрель/i.test(text) ? 'С октября по апрель' : undefined
  const groups = lines.flatMap((line) => {
    const match = line.match(
      /^(?:Воскресенье:\s*)?(\d\d[.:]\d\d\s*[-–—]\s*\d\d[.:]\d\d)\s*\(([^)]+)\)/i,
    )
    return match && location && /воскресень/i.test(text)
      ? [{ ages: match[2], schedule: 'Воскресенье ' + match[1], location }]
      : []
  })
  return { groups, period, fee }
}
export const sessions = [
  { path: '/slavyanskaya-saga-2026/', title: 'Славянская сага', slug: 'slavyanskaya-saga' },
  { path: '/leto-2026-yarkie-lyudi/', title: 'Яркие люди. Контент батл', slug: 'yarkie-lyudi' },
  { path: '/summer-2026-podrostki/', title: 'Струны мира. Легенды', slug: 'struny-mira' },
  {
    path: '/autumn-2026-1smena/',
    title: 'Путешествие в Хогвартс',
    slug: 'puteshestvie-v-hogvarts',
  },
  { path: '/winter2027/', title: 'Рождество с Хранителями снов', slug: 'hraniteli-snov' },
  { path: '/spring-2027/', title: 'Навстречу Стране Чудес', slug: 'strana-chudes' },
]
export function season(date: string): 'winter' | 'spring' | 'summer' | 'autumn' {
  const month = Number(date.slice(5, 7))
  return month === 12 || month < 3
    ? 'winter'
    : month < 6
      ? 'spring'
      : month < 9
        ? 'summer'
        : 'autumn'
}
