export type Detail = 'albums' | 'sessions' | 'news' | 'courses' | 'pages' | 'people'
export type Listing = 'news' | 'reviews'
export type Directory = 'albums' | 'people' | 'venues' | 'videos'

export type Rule =
  | { kind: 'detail'; collection: Detail; key: string }
  | { kind: 'directory'; collection: Directory }
  | { kind: 'list'; collection: Listing; keys: string[]; category?: string }
  | { kind: 'summer'; year: number; keys: string[] }
  | { kind: 'keep' | 'exclude'; reason: string }

export type Plan = { version: 1; routes: { path: string; rule: Rule }[] }

// Targets always live inside these namespaces. A legacy source can never shadow them.
const reserved = new Set([
  'admin',
  'api',
  'health',
  'legacy-route',
  'preview',
  'parents',
  'sessions',
  'team',
  'about',
  'info',
  'contact',
  'venues',
  'news',
  'reviews',
  'videos',
  'photos',
  'programs',
  'seasons',
  'courses',
  'docs',
  'wp-content',
  '_next',
  'assets',
])

export function legacyPath(pathname: string): string | null {
  if (!pathname.startsWith('/') || /%(2f|5c)/i.test(pathname)) return null
  let path: string
  try {
    path = decodeURIComponent(pathname).normalize('NFC')
  } catch {
    return null
  }
  if (path === '/') return path
  if (path.includes('//') || !/^\/[\p{Letter}\p{Number}\p{Mark}\p{So}\u200d/_-]+$/u.test(path))
    return null
  return path.replace(/\/$/, '')
}

export function reservedPath(path: string) {
  return path === '/' || reserved.has(path.split('/')[1].toLowerCase())
}

const keyPatterns = {
  albums: /^(legacy:album:\d+|vodoleycamp:album:hogwarts-2024)$/,
  sessions: /^(legacy:sessions:wp-\d+|vodoleycamp:session:autumn-2026-1smena)$/,
  news: /^legacy:news:wp-\d+$/,
  courses: /^legacy:courses:wp-\d+$/,
  people: /^legacy:people:wp-\d+$/,
  pages: /^legacy:pages:wp-\d+$/,
  reviews: /^legacy:review:\d+$/,
}
function validKey(collection: keyof typeof keyPatterns, key: string) {
  return (
    typeof key === 'string' &&
    Object.hasOwn(keyPatterns, collection) &&
    keyPatterns[collection].test(key)
  )
}
function validKeys(collection: Listing | 'sessions', keys: string[]) {
  return (
    Array.isArray(keys) &&
    keys.length > 0 &&
    keys.length <= 100 &&
    new Set(keys).size === keys.length &&
    keys.every((k) => validKey(collection, k))
  )
}

function valid(rule: Rule) {
  switch (rule.kind) {
    case 'directory':
      return ['albums', 'people', 'venues', 'videos'].includes(rule.collection)
    case 'detail':
      return (
        ['albums', 'sessions', 'people', 'pages', 'news', 'courses'].includes(rule.collection) &&
        validKey(rule.collection, rule.key)
      )
    case 'list':
      return (
        ['news', 'reviews'].includes(rule.collection) &&
        validKeys(rule.collection, rule.keys) &&
        (rule.category === undefined ||
          (rule.collection === 'news' &&
            typeof rule.category === 'string' &&
            /^[\p{Letter}\p{Number}_-]{1,100}$/u.test(rule.category)))
      )
    case 'summer':
      return (
        Number.isInteger(rule.year) &&
        rule.year >= 1000 &&
        rule.year < 10000 &&
        validKeys('sessions', rule.keys)
      )
    case 'exclude':
    case 'keep':
      return typeof rule.reason === 'string' && rule.reason.length > 0
    default:
      return false
  }
}

// Never accept a raw target URL from the mapping file.
export function compile(plan: Plan) {
  if (plan.version !== 1 || !Array.isArray(plan.routes))
    throw new Error('Неизвестный формат карты переходов.')
  const seen = new Set<string>()
  const mapped = new Map<string, Rule>()
  for (const { path, rule } of plan.routes) {
    const source = legacyPath(path)
    if (!source || seen.has(source) || !valid(rule))
      throw new Error('Некорректная или повторная запись карты: ' + path)
    seen.add(source)
    if (rule.kind === 'keep' || rule.kind === 'exclude') continue
    if (reservedPath(source)) throw new Error('Конфликт с действующим адресом: ' + path)
    mapped.set(source, rule)
  }
  return mapped
}
