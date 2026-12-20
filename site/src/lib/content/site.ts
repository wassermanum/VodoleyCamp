import type { SiteSetting } from '@/payload-types'
export const trial = process.env.TRIAL_BUILD === '1'
export const live = !trial && process.env.SITE_MODE === 'public'
export const siteURL = new URL(process.env.SITE_URL || 'http://localhost:3000')
export const phoneHref = (phone: string) => 'tel:' + phone.replace(/[^0-9+]/g, '')
export function newsCategory(value: string) {
  if (value === 'news') return 'Новости'
  if (value === 'announce') return 'Анонсы'
  if (value === 'лагерь') return 'Лагерь'
  return value
}
export const defaultMenu = [
  { label: 'О нас', path: '/about' },
  { label: 'Наши проекты', path: '/sessions' },
  { label: 'Фото и видео', path: '/photos' },
  { label: 'Отзывы', path: '/reviews' },
  { label: 'Контакты', path: '/contact' },
]
const defaultFooter = defaultMenu.filter(({ path }) => path !== '/reviews')

export function menu(settings: SiteSetting, footer = false) {
  const links = settings.navigation?.filter((item) => footer || !item.footerOnly)
  if (!links?.length) return footer ? defaultFooter : defaultMenu
  return links.map(({ label, path }) => ({
    label,
    path: path.replace(/^\/programs\/?(?=$|[?#])/, '/sessions'),
  }))
}
export function legacyAlbumLink(url?: string | null) {
  if (!url) return null
  try {
    const source = new URL(url)
    if (source.protocol !== 'https:' || source.hostname === siteURL.hostname) return null
    if (live && ['vodoleycamp.ru', 'www.vodoleycamp.ru'].includes(source.hostname)) return null
    return source.href
  } catch {
    return null
  }
}
export const sections = {
  about: 'О нас',
  info: 'Условия и документы',
  courses: 'Городские проекты',
  news: 'Новости',
  reviews: 'Отзывы',
  team: 'Наша команда',
  venues: 'Базы отдыха',
  videos: 'Видео',
  contact: 'Контакты',
}
