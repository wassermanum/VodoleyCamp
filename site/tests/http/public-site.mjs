import 'dotenv/config'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'

if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_test'))
  throw Error('Нужна отдельная база с суффиксом _test.')
const socket = net.createServer()
socket.listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((resolve) => socket.close(resolve))
const origin = 'http://127.0.0.1:' + port
const require = createRequire(import.meta.url)
const storage = await mkdtemp(join(tmpdir(), 'vodoley-http-'))
const child = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      LOCAL_STORAGE_ROOT: storage,
      SITE_URL: origin,
      SITE_MODE: 'staging',
      SITE_EDITOR_PREVIEW: '1',
      LEGACY_ROUTES_FILE: '',
      SMTP_HOST: '',
      SMTP_PORT: '',
      SMTP_FROM_ADDRESS: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
    },
    windowsHide: true,
  },
)
const stopped = once(child, 'exit')
const records = []
let token
let testAdmin
async function api(method, path, body) {
  const multi = body instanceof FormData
  const headers = token ? { Authorization: 'JWT ' + token } : {}
  if (body && !multi) headers['Content-Type'] = 'application/json'
  const response = await fetch(origin + '/api/' + path, {
    method,
    headers,
    body: multi ? body : JSON.stringify(body),
  })
  assert.ok(response.ok, method + ' ' + path + ' → ' + response.status)
  return response.json()
}
async function create(collection, data) {
  const { doc } = await api('POST', collection, data)
  records.push(collection + '/' + doc.id)
  return doc
}
async function visibleText(path) {
  const response = await fetch(origin + path)
  assert.equal(response.status, 200, path)
  return (await response.text())
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/gu, ' ')
}
try {
  let ready = false
  for (let attempt = 0; attempt < 120; attempt++) {
    assert.equal(child.exitCode, null, 'Сервер завершился до проверки')
    try {
      ready = (await fetch(origin + '/api/users/init')).ok
    } catch {
      /* still starting */
    }
    if (ready) break
    await delay(500)
  }
  assert.ok(ready, 'Сервер не запустился вовремя')
  await visibleText('/admin')
  const slug = 'http-' + randomUUID()
  const account = { email: slug + '@example.invalid', password: randomUUID() }
  const { user } = await api('POST', 'users/first-register', account)
  testAdmin = { id: user.id, email: account.email }
  token = (await api('POST', 'users/login', account)).token
  assert.equal(user.role, 'admin')
  for (const method of ['PATCH', 'DELETE']) {
    const response = await fetch(origin + '/api/users/' + user.id, {
      method,
      headers: {
        Authorization: 'JWT ' + token,
        ...(method === 'PATCH' && { 'Content-Type': 'application/json' }),
      },
      body: method === 'PATCH' ? JSON.stringify({ role: 'editor' }) : undefined,
    })
    assert.equal(response.status, 409, 'Нельзя убрать последнего администратора.')
    assert.equal((await api('GET', 'users/' + user.id)).role, 'admin')
  }
  const venue = await create('venues', { title: 'Проверочная база', locality: 'Тест' })
  const program = await create('programs', {
    slug,
    title: 'Контрольная программа',
    summary: 'Вымышленная запись',
    _status: 'published',
  })
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
  const data = {
    program: program.id,
    venue: venue.id,
    startDay: day(10),
    endDay: day(14),
    season: 'autumn',
    minAge: 8,
    maxAge: 14,
    price: 12345,
    enrollment: 'open',
    bookingURL: 'https://example.invalid/book',
    _status: 'published',
  }
  const first = await create('sessions', { ...data, edition: program.summary })
  const second = await create('sessions', { ...data, price: 21000 })
  await api('PATCH', 'sessions/' + first.id, { price: 15678, _status: 'published' })
  for (const path of ['/', '/programs', '/programs/' + slug, '/sessions/' + first.id]) {
    assert.match(await visibleText(path), /15 678 ₽/, path)
  }
  assert.match(await visibleText('/sessions/' + second.id), /21 000 ₽/)
  for (const sessionTheme of ['autumn', 'winter', 'spring', 'summer', 'neutral']) {
    const { doc } = await api('PATCH', 'sessions/' + first.id, {
      sessionTheme,
      _status: 'published',
    })
    assert.equal(doc.season, data.season)
    const response = await fetch(origin + '/sessions/' + first.id)
    assert.equal(response.status, 200)
    const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    assert.ok(html.includes('href="' + data.bookingURL + '"'))
    if (sessionTheme === 'neutral') {
      assert.doesNotMatch(html, /data-session-theme=|\/journal\/seasons\//)
    } else {
      assert.ok(html.includes('data-session-theme="' + sessionTheme + '"'))
      for (const art of ['scene', 'air', 'friend', 'sprig']) {
        const path = '/journal/seasons/' + sessionTheme + '/' + art + '.webp'
        assert.ok(html.includes(path), path)
        const asset = await fetch(origin + path)
        assert.equal(asset.status, 200, path)
        const metadata = await sharp(Buffer.from(await asset.arrayBuffer())).metadata()
        assert.equal(metadata.hasAlpha, true, path)
      }
    }
  }
  assert.doesNotMatch(
    await (await fetch(origin + '/sessions/' + second.id)).text(),
    /data-session-theme=/,
  )
  assert.equal((await visibleText('/programs')).split(program.summary).length, 2)
  const png = await sharp({
    create: { width: 480, height: 400, channels: 3, background: '#0080ff' },
  })
    .png()
    .toBuffer()
  const form = new FormData()
  form.set('file', new Blob([png], { type: 'image/png' }), slug + '.png')
  form.set(
    '_payload',
    JSON.stringify({
      alt: 'Одноцветный тестовый файл',
      source: 'Тест',
      kind: 'illustration',
      approved: false,
    }),
  )
  const media = await create('media', form)
  for (const approved of [false, true, false]) {
    await api('PATCH', 'media/' + media.id, { approved })
    for (const name of [media.filename, media.sizes.thumbnail.filename]) {
      const r = await fetch(origin + '/api/media/file/' + name)
      assert.ok(approved ? r.status === 200 : [403, 404].includes(r.status), name)
      if (approved) assert.match(r.headers.get('cache-control') || '', /no-store/)
      await r.arrayBuffer()
    }
  }
  await api('PATCH', 'media/' + media.id, { approved: true })
  const album = await create('albums', {
    title: 'Проверочный альбом',
    year: 2020,
    slug,
    program: program.id,
    session: first.id,
    photos: [{ file: media.id, caption: 'Опубликованная подпись' }],
    _status: 'published',
  })
  await api('PATCH', 'albums/' + album.id + '?draft=true', {
    photos: [{ file: media.id, caption: 'Черновая подпись' }],
    _status: 'draft',
  })
  assert.match(await visibleText('/photos/' + slug), /Опубликованная подпись/)
  assert.match(await visibleText('/programs/' + slug), /Проверочный альбом/)
  const preview = origin + '/preview/albums/' + album.id
  assert.equal((await fetch(preview)).status, 404)
  const privateView = await fetch(preview, { headers: { Authorization: 'JWT ' + token } })
  assert.equal(privateView.status, 200)
  assert.match(await privateView.text(), /Черновая подпись/)
  const editorView = await fetch(origin + '/photos/' + slug, {
    headers: { Authorization: 'JWT ' + token },
  })
  assert.equal(editorView.status, 200)
  assert.match(await editorView.text(), /Черновая подпись/)
  assert.doesNotMatch(await visibleText('/photos/' + slug), /Черновая подпись/)
  assert.equal((await fetch(origin + '/api/archive-entries')).status, 403)
  const person = await create('people', {
    name: 'Проверочный инструктор',
    bio: 'Тест',
    _status: 'published',
  })
  await api('PATCH', 'sessions/' + first.id, {
    team: [{ person: person.id, role: 'Инструктор' }],
    _status: 'published',
  })
  assert.match(await visibleText('/sessions/' + first.id), /Проверочный инструктор/)
  await create('news', {
    slug,
    title: 'Летняя новость',
    body: 'Анонс программы',
    category: 'Лето',
    publishedAt: new Date().toISOString(),
    _status: 'published',
  })
  await create('courses', {
    slug,
    title: 'Мастерская',
    body: 'Проверка',
    period: 'Октябрь',
    fee: '100 ₽',
    groups: [{ ages: '14+', schedule: 'Пт', location: 'Центр' }],
    _status: 'published',
  })
  await create('reviews', {
    title: 'Скрытый отзыв',
    body: 'Не публиковать',
    approved: false,
    _status: 'published',
  })
  await create('reviews', {
    title: 'Открытый отзыв',
    body: 'Публиковать',
    approved: true,
    _status: 'published',
  })
  assert.doesNotMatch(await visibleText('/reviews'), /Скрытый отзыв/)
  assert.match(await visibleText('/reviews'), /Открытый отзыв/)
  assert.match(await visibleText('/courses/' + slug), /Мастерская/)
  assert.match(await visibleText('/news/' + slug), /Анонс программы/)
  assert.match(await visibleText('/'), /Летняя новость/)
  assert.match(await visibleText('/seasons/' + day(10).slice(0, 4) + '/autumn'), /15 678 ₽/)
  for (const path of [
    '/about',
    '/venues',
    '/info',
    '/videos',
    '/contact',
    '/team',
    '/news',
    '/courses',
    '/health',
  ])
    await visibleText(path)
  assert.match(await visibleText('/robots.txt'), /Disallow: \/(?: |$)/)
  assert.equal((await visibleText('/sitemap.xml')).trim(), '')
  assert.equal((await fetch(origin + '/not-an-index')).status, 404)
  const pdfForm = new FormData()
  pdfForm.set(
    'file',
    new Blob([await readFile(new URL('./blank.pdf', import.meta.url))], {
      type: 'application/pdf',
    }),
    slug + '.pdf',
  )
  pdfForm.set('_payload', JSON.stringify({ title: 'Контрольный PDF', approved: true }))
  const pdf = await create('documents', pdfForm)
  const documentResponse = await fetch(origin + '/api/documents/file/' + pdf.filename)
  assert.equal(documentResponse.status, 200)
  assert.match(documentResponse.headers.get('cache-control') || '', /no-store/)
  await documentResponse.arrayBuffer()
  const guide = await create('pages', {
    slug,
    title: 'Памятка перед выездом',
    documents: [pdf.id],
    _status: 'published',
    body: {
      root: {
        type: 'root',
        version: 1,
        direction: 'ltr',
        format: '',
        indent: 0,
        children: [
          {
            type: 'paragraph',
            version: 1,
            direction: 'ltr',
            format: '',
            indent: 0,
            children: [
              {
                type: 'text',
                version: 1,
                text: 'Список вещей',
                format: 0,
                detail: 0,
                mode: 'normal',
                style: '',
              },
            ],
          },
        ],
      },
    },
  })
  assert.match(await visibleText('/parents/' + slug), /Контрольный PDF/)
  if (process.env.BROWSER_CHECK === '1') {
    const browser = spawn('python', ['tests/http/browser.py', origin, slug, String(first.id)], {
      stdio: 'inherit',
      windowsHide: true,
    })
    const [exit] = await once(browser, 'exit')
    assert.equal(exit, 0, 'Browser checks')
  }
  await api('PATCH', 'documents/' + pdf.id, { approved: false })
  assert.doesNotMatch(await visibleText('/parents/' + slug), /Контрольный PDF/)
  assert.ok(
    [403, 404].includes((await fetch(origin + '/api/documents/file/' + pdf.filename)).status),
  )
  await api('PATCH', 'pages/' + guide.id + '?draft=true', {
    title: 'Сохранённый черновик',
    _status: 'draft',
  })
  assert.doesNotMatch(await visibleText('/parents/' + slug), /Сохранённый черновик/)
  for (const [collection, id] of [
    ['programs', program.id],
    ['sessions', first.id],
    ['pages', guide.id],
  ]) {
    const url = origin + '/preview/' + collection + '/' + id
    assert.equal((await fetch(url)).status, 404)
    const preview = await fetch(url, { headers: { Authorization: 'JWT ' + token } })
    assert.equal(preview.status, 200)
    if (collection === 'pages') assert.match(await preview.text(), /Сохранённый черновик/)
  }
  await api('PATCH', 'programs/' + program.id, { _status: 'draft' })
  for (const path of [
    '/programs/' + slug,
    '/sessions/' + first.id,
    '/sessions/' + second.id,
    '/api/sessions/' + first.id,
    '/photos/' + slug,
  ]) {
    assert.ok([403, 404].includes((await fetch(origin + path)).status), path)
  }
  console.log(
    'Пройдены проверки публичных страниц, редакторской публикации и прямых ссылок на файлы.',
  )
} finally {
  try {
    for (const path of records.reverse()) await api('DELETE', path)
  } finally {
    child.kill()
    await stopped
    try {
      if (testAdmin) {
        const cleanup = spawn(
          process.execPath,
          ['--import', 'tsx', 'tests/http/cleanup-admin.ts', String(testAdmin.id), testAdmin.email],
          {
            stdio: 'inherit',
            env: { ...process.env, LOCAL_STORAGE_ROOT: storage, DISABLE_PAYLOAD_HMR: 'true' },
            windowsHide: true,
          },
        )
        const [exit] = await once(cleanup, 'exit')
        assert.equal(exit, 0, 'Не удалось убрать тестовую учётную запись.')
      }
    } finally {
      await rm(storage, { recursive: true, force: true })
    }
  }
}
