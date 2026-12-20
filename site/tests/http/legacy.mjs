import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import net from 'node:net'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'

if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_test'))
  throw Error('Use a disposable _test database.')
const folder = await mkdtemp(join(tmpdir(), 'vodoley-redirects-'))
const autumn = '/autumn-2026-1smena'
const album = '/foto/gallery/osen-2024-puteshestvie-v-hogvarts'
const fallback = join(folder, 'legacy-routes.json')
await writeFile(
  fallback,
  JSON.stringify({
    version: 1,
    routes: [
      {
        path: autumn + '/',
        rule: {
          kind: 'detail',
          collection: 'sessions',
          key: 'vodoleycamp:session:autumn-2026-1smena',
        },
      },
      {
        path: album + '/',
        rule: { kind: 'detail', collection: 'albums', key: 'vodoleycamp:album:hogwarts-2024' },
      },
    ],
  }),
)
const socket = net.createServer()
socket.listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((resolve) => socket.close(resolve))
const origin = 'http://127.0.0.1:' + port
const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
const server = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], {
  windowsHide: true,
  stdio: 'inherit',
  env: {
    ...process.env,
    SITE_URL: origin,
    SITE_MODE: 'public',
    SITE_THEME: 'plain',
    PAYLOAD_SECRET: randomUUID(),
    LOCAL_STORAGE_ROOT: folder,
    LEGACY_ROUTES_FILE: process.env.LEGACY_ROUTES_FILE || fallback,
  },
})
const stopped = once(server, 'exit')
const manual = (path) => fetch(origin + path, { redirect: 'manual' })
async function checkRedirect(path, status, expected) {
  const response = await manual(path)
  assert.equal(response.status, status, path)
  const location = response.headers.get('location')
  assert.ok(location, path)
  assert.equal(new URL(location, origin).href, origin + expected, path)
}
try {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(origin + '/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await delay(500)
  }
  const r = await manual(autumn + '?campaign=ignored')
  assert.equal(r.status, 307, autumn)
  const target = r.headers.get('location')
  assert.match(target, /^\/sessions\/\d+$/)
  const page = await manual(target)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /data-theme="plain"/)
  assert.doesNotMatch(html, /name="robots" content="noindex/)
  assert.ok(
    (await (await manual('/robots.txt')).text()).includes('Sitemap: ' + origin + '/sitemap.xml'),
  )
  const sitemap = await (await manual('/sitemap.xml')).text()
  assert.ok(sitemap.includes('<loc>' + origin + '/sessions</loc>'))
  assert.ok(sitemap.includes('<loc>' + origin + target + '</loc>'))
  assert.doesNotMatch(sitemap, /\/(admin|preview|api)\//)
  assert.ok(!sitemap.includes(origin + '/programs'))
  assert.ok(!sitemap.includes('/photos/hogwarts-2024'))
  assert.equal((await manual('/photos/hogwarts-2024')).status, 404)
  assert.ok(!(await (await manual('/photos')).text()).includes('/photos/hogwarts-2024'))
  const withSlash = await fetch(origin + autumn + '/')
  assert.equal(withSlash.url, origin + target)
  assert.equal((await manual(album)).status, 404)
  assert.equal((await manual('/legacy-route?source=' + autumn)).status, 404)
  assert.equal((await manual('/wp-content/uploads/non-existent.jpg')).status, 404)
  await checkRedirect('/programs', 308, '/sessions')
  await checkRedirect(
    '/programs?age=7&year=2026&season=autumn&campaign=ignored&page=2',
    308,
    '/sessions?season=autumn&year=2026&age=7&page=2',
  )
  await checkRedirect('/programs/puteshestvie-v-hogvarts', 307, target)
  assert.equal((await manual('/programs/no-such-program')).status, 404)
  const catalog = await manual('/sessions?season=autumn&year=2026&age=7')
  assert.equal(catalog.status, 200)
  const cards = (await catalog.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  assert.doesNotMatch(cards, /Прошедшие заезды|из архива/)
  const historical = await manual('/seasons/2026/autumn')
  assert.equal(historical.status, 200)
  assert.ok((await historical.text()).includes('href="' + target + '"'))
  assert.doesNotMatch(cards, /href="\/programs/)
  console.log('Legacy pilot redirects verified, empty album remains unavailable.')
} finally {
  server.kill()
  await stopped
  await rm(folder, { recursive: true, force: true })
}
