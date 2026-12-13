import { compile, legacyPath, type Detail, type Plan, type Rule } from './routes'

type Page = {
  kind: string
  wp?: number
  fooId?: number
  postIds?: number[]
  reviewIds?: number[]
  links?: string[]
}
export type Inventory = {
  pages: Record<string, Page>
  redirect301: Record<string, string>
  http404: Record<string, unknown>
  endpoints: Record<string, { url: string }>
}
export type Draft = { source: string; importKey: string }
const collections: Record<string, Detail> = {
  session: 'sessions',
  album: 'albums',
  article: 'news',
  profile: 'people',
  course: 'courses',
  about: 'pages',
  guide: 'pages',
  payments: 'pages',
  contract: 'pages',
  jobs: 'pages',
  privacy: 'pages',
  loyalty: 'pages',
}

export function generatePlan(inventory: Inventory, drafts: Draft[]) {
  const sources = new Map<string, string>()
  for (const { source, importKey } of drafts) {
    if (sources.has(importKey)) throw new Error('Повторный ключ импорта: ' + importKey)
    sources.set(importKey, source)
  }
  function checked(path: string, key: string) {
    if (sources.get(key) !== path) throw new Error('Не совпадают источник и ключ импорта: ' + path)
    return key
  }
  function keyFor(path: string, p: Page, collection: Detail) {
    const id = collection === 'albums' ? 'album:' + p.fooId : collection + ':wp-' + p.wp
    const key = checked(path, 'legacy:' + id)
    if (key === 'legacy:album:14043') return 'vodoleycamp:album:hogwarts-2024'
    if (key === 'legacy:sessions:wp-12735') return 'vodoleycamp:session:autumn-2026-1smena'
    return key
  }
  const pages = Object.entries(inventory.pages)
  const posts = new Map(
    pages.filter(([, p]) => p.kind === 'article').map(([path, p]) => [p.wp, path]),
  )
  function decision(path: string, p: Page): Rule {
    if (Object.hasOwn(collections, p.kind)) {
      const collection = collections[p.kind]
      return { kind: 'detail', collection, key: keyFor(path, p, collection) }
    }
    switch (p.kind) {
      case 'home':
      case 'contact':
        return { kind: 'keep', reason: 'Существующий адрес сохранён.' }
      case 'demo':
        return { kind: 'exclude', reason: 'Демонстрационная страница старой темы.' }
      case 'gallery':
        return { kind: 'directory', collection: 'albums' }
      case 'venues':
        return { kind: 'directory', collection: 'venues' }
      case 'team':
        return { kind: 'directory', collection: 'people' }
      case 'video':
        return { kind: 'directory', collection: 'videos' }
      case 'season': {
        const year = Number(/^\/leto-(\d{4})\/?$/.exec(path)?.[1])
        const keys = (p.links || [])
          .filter((link) => inventory.pages[link]?.kind === 'session')
          .map((link) => keyFor(link, inventory.pages[link], 'sessions'))
        return { kind: 'summer', year, keys }
      }
      case 'reviews':
        return {
          kind: 'list',
          collection: 'reviews',
          keys: (p.reviewIds || []).map((id) => checked(path, 'legacy:review:' + id)),
        }
      case 'blog':
      case 'category': {
        const keys = (p.postIds || []).map((id) => {
          const article = posts.get(id)
          if (!article) throw new Error('Отсутствует новость: ' + id)
          return checked(article, 'legacy:news:wp-' + id)
        })
        return {
          kind: 'list',
          collection: 'news',
          keys,
          ...(p.kind === 'category' ? { category: path.split('/')[2] } : {}),
        }
      }
      default:
        throw new Error('Неизвестное назначение страницы: ' + path)
    }
  }
  const routes = pages.map(([path, p]) => ({ path, rule: decision(path, p) }))
  const plan: Plan = { version: 1, routes }
  const mapped = compile(plan)
  const aliases = []
  for (const [source, target] of Object.entries(inventory.redirect301)) {
    if (Object.hasOwn(inventory.http404, source)) continue
    const path = legacyPath(source)
    if (!path || path !== legacyPath(target) || !mapped.has(path))
      throw new Error('Не проверен старый переход: ' + source)
    aliases.push(source)
  }
  const documents = Object.values(inventory.endpoints)
    .map((e) => e.url)
    .filter((url) => /^\/docs\/[^/]+\.docx$/i.test(url))
  return {
    ...plan,
    aliases,
    excluded: {
      broken: Object.keys(inventory.http404),
      documents,
      uploads: '/wp-content/uploads/',
      reason: 'Битые ссылки и файлы не перенаправляются. Для публикации файлов нужен допуск в CMS.',
    },
  }
}
