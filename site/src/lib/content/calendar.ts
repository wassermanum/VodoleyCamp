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
