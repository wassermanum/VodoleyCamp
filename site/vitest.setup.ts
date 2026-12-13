import 'dotenv/config'
import { afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
for (const key of Object.keys(process.env)) if (key.startsWith('SMTP_')) delete process.env[key]
delete process.env.LEGACY_ROUTES_FILE
process.env.SITE_MODE = 'staging'
process.env.SITE_EDITOR_PREVIEW = '0'
const storage = mkdtempSync(join(tmpdir(), 'vodoley-int-'))
process.env.LOCAL_STORAGE_ROOT = storage
afterAll(() => rmSync(storage, { force: true, recursive: true }))
const url = new URL(process.env.DATABASE_URL || '')
if (!url.pathname.endsWith('_test'))
  throw new Error(
    'Для интеграционных тестов нужна отдельная DATABASE_URL с именем базы, оканчивающимся на _test.',
  )
