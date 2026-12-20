import type { Course, Session } from '@/payload-types'

export const seasons = { winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень' }
export const enrollment = {
  announced: 'Анонсирован',
  open: 'Набор открыт',
  full: 'Мест нет',
  closed: 'Набор закрыт',
  cancelled: 'Отменён',
}
export const options = (values: Record<string, string>) =>
  Object.entries(values).map(([value, label]) => ({ value, label }))
export function isCalendarDay(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
export function localDay(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
export function validBookingURL(value?: string | null) {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

type Period = Pick<Session, 'season' | 'startDay' | 'endDay' | 'plannedYear'>
const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
export function validPeriod(s: Period) {
  if (!s.startDay && !s.endDay)
    return Boolean(
      s.season &&
      Number.isInteger(s.plannedYear) &&
      s.plannedYear &&
      s.plannedYear >= 1000 &&
      s.plannedYear <= 9999,
    )
  return Boolean(
    s.startDay &&
    s.endDay &&
    isCalendarDay(s.startDay) &&
    isCalendarDay(s.endDay) &&
    s.startDay <= s.endDay,
  )
}
export function projectYear(s: Period) {
  return s.startDay?.slice(0, 4) || String(s.plannedYear ?? '')
}
export function projectPeriod(s: Period) {
  if (!validPeriod(s)) return 'Даты уточняются'
  if (s.startDay && s.endDay)
    return dateFormat.formatRange(new Date(s.startDay), new Date(s.endDay))
  return seasons[s.season] + ' ' + projectYear(s)
}

export function ageLabel(min?: number | null, max?: number | null) {
  if (min == null || max == null) return 'Возраст уточняется'
  if (min === max) {
    const n = min % 100
    return (
      min +
      ' ' +
      (n >= 11 && n <= 14
        ? 'лет'
        : n % 10 === 1
          ? 'год'
          : n % 10 >= 2 && n % 10 <= 4
            ? 'года'
            : 'лет')
    )
  }
  return min + '–' + max + ' лет'
}
const placeForms = new Intl.PluralRules('ru')
export function placesLabel(n?: number | null) {
  if (n == null || !Number.isSafeInteger(n) || n < 0) return 'Наличие мест уточняется'
  if (n === 0) return 'Мест нет'
  const form = placeForms.select(n)
  if (form === 'one') return 'Осталось ' + n + ' место'
  return 'Осталось ' + n + (form === 'few' ? ' места' : ' мест')
}
export function courseTitle(c: Pick<Course, 'title'>) {
  return c.title.replace(/\s*\(от \d+ до \d+ лет\)\s*$/i, '').trim()
}
export function courseAge(c: Pick<Course, 'title' | 'groups'>) {
  const match = c.title.match(/\(от (\d+) до (\d+) лет\)/i)
  if (match) return ageLabel(Number(match[1]), Number(match[2]))
  const ages = c.groups
    ?.map((g) => g.ages?.trim().replace(/(\d)\s*-\s*(\d)/g, '$1–$2'))
    .filter(Boolean)
  return Array.from(new Set(ages)).join(', ') || 'Возраст уточняется'
}
export function courseFee(c: Pick<Course, 'fee'>) {
  return c.fee?.trim() || 'Стоимость уточняется'
}
