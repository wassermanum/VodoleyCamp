import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { compile, legacyPath, reservedPath, type Rule } from './routes'

let cached: { file: string; routes: Map<string, Rule> } | undefined

export function lookup(pathname: string) {
  const file = process.env.LEGACY_ROUTES_FILE
  if (!file || !isAbsolute(file) || process.env.TRIAL_BUILD === '1') return
  const path = legacyPath(pathname)
  if (!path || reservedPath(path)) return
  if (cached?.file !== file) {
    try {
      const json = readFileSync(/* turbopackIgnore: true */ file, 'utf8')
      cached = { file, routes: compile(JSON.parse(json)) }
    } catch {
      console.error('Карта старых адресов не загружена. Проверьте файл и перезапустите приложение.')
      cached = { file, routes: new Map() }
    }
  }
  return cached.routes.get(path)
}
