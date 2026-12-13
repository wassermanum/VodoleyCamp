import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { generatePlan, type Draft, type Inventory } from '../src/lib/legacy/plan'

const index = process.argv.indexOf('--archive')
const root = index >= 0 ? process.argv[index + 1] : ''
if (!root || root.startsWith('--')) throw new Error('Укажите --archive и путь к локальному архиву.')
const read = async (file: string) =>
  (await readFile(path.join(root, file), 'utf8')).replace(/^\uFEFF/, '')
const inventory: Inventory = JSON.parse(await read('source/inventory.json'))
const drafts: Draft[] = []
for (const collection of ['albums', 'sessions', 'pages', 'people', 'courses', 'news', 'reviews']) {
  const lines = (await read('data/drafts/' + collection + '.jsonl')).split(/\r?\n/).filter(Boolean)
  for (const line of lines) {
    const { source, importKey } = JSON.parse(line)
    drafts.push({ source, importKey })
  }
}
const plan = generatePlan(inventory, drafts)
const outIndex = process.argv.indexOf('--output-dir')
const out = outIndex >= 0 ? process.argv[outIndex + 1] : path.join(root, 'reports')
if (!out || out.startsWith('--')) throw new Error('Для --output-dir нужен путь к закрытой папке.')
const file = path.join(out, 'legacy-routes.json')
const text = JSON.stringify(plan, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if ((await readFile(file, 'utf8')).replace(/\r\n/g, '\n') !== text)
    throw new Error('Карта не совпадает с текущим архивом.')
} else {
  await mkdir(out, { recursive: true })
  await writeFile(file, text, { mode: 0o600 })
}
console.log('Проверено страниц:', plan.routes.length, 'вариантов без слеша:', plan.aliases.length)
