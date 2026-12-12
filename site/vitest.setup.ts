import 'dotenv/config'
import { afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const storage = mkdtempSync(join(tmpdir(), 'vodoley-int-'))
process.env.LOCAL_STORAGE_ROOT = storage
afterAll(() => rmSync(storage, { force: true, recursive: true }))
const url = new URL(process.env.DATABASE_URL || '')
if (!url.pathname.endsWith('_test'))
  throw new Error(
    'Для интеграционных тестов нужна отдельная DATABASE_URL с именем базы, оканчивающимся на _test.',
  )
