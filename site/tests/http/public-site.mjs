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
      SITE_GUEST_PREVIEW: '0',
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
async function renderedHTML(path) {
  const response = await fetch(origin + path)
  assert.equal(response.status, 200, path)
  return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
}
async function visibleText(path) {
  return (await renderedHTML(path)).replace(/<[^>]+>/g, ' ').replace(/\s+/gu, ' ')
}

async function checkViewerPages(slug) {
  const photos = []
  for (let i = 1; i <= 25; i++) {
    const png = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: i * 10, g: 100, b: 80 } },
    })
      .png()
      .toBuffer()
    const image = new FormData()
    image.set('file', new Blob([png], { type: 'image/png' }), 'viewer-' + i + '.png')
    image.set('_payload', JSON.stringify({ alt: 'Кадр ' + i }))
    const file = await create('media', image)
    photos.push({ file: file.id, caption: 'Фото ' + i })
  }
  await create('albums', {
    title: 'Проверка перелистывания',
    slug,
    general: true,
    year: 2018,
    photos,
    _status: 'published',
  })

  const endpoint = origin + '/photos/' + slug + '/frames'
  const sources = new Set()
  for (const page of [1, 2]) {
    const response = await fetch(endpoint + '?page=' + page)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control') || '', /private, no-store/)
    const result = await response.json()
    assert.deepEqual(Object.keys(result).sort(), ['frames', 'page', 'pageSize', 'total'])
    assert.equal(result.page, page)
    assert.equal(result.pageSize, 24)
    assert.equal(result.total, 25)
    assert.equal(result.frames.length, page === 1 ? 24 : 1)
    for (const frame of result.frames) {
      const position = sources.size + 1
      assert.deepEqual(Object.keys(frame).sort(), ['alt', 'caption', 'ratio', 'src'])
      assert.equal(frame.ratio, 320 / 240)
      assert.equal(frame.alt, 'Кадр ' + position)
      assert.equal(frame.caption, 'Фото ' + position)
      const image = new URL(frame.src, origin)
      assert.equal(image.origin, origin)
      assert.match(image.pathname, /^\/api\/media\/file\//)
      sources.add(image.pathname)
    }
  }
  assert.equal(sources.size, 25)
  for (const page of ['0', '-1', '1.2', '1&page=2', '100001']) {
    assert.equal((await fetch(endpoint + '?page=' + page)).status, 400)
  }
  assert.equal((await fetch(endpoint + '?page=3')).status, 404)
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
  // Create media and reusable content before their dependants so reverse cleanup
  // removes all relationships (including version history) before the upload.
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
      approvalBasis: 'Служебное поле',
    }),
  )
  const media = await create('media', form)
  assert.equal(media.approved, true)
  assert.equal(media.approvalBasis, undefined)
  for (const name of [media.filename, media.sizes.thumbnail.filename]) {
    const r = await fetch(origin + '/api/media/file/' + name)
    assert.equal(r.status, 200, name)
    assert.match(r.headers.get('cache-control') || '', /no-store/)
    await r.arrayBuffer()
  }
  const { doc: editedMedia } = await api('PATCH', 'media/' + media.id, { approved: false })
  assert.equal(editedMedia.approved, true)
  const guestMedia = await fetch(origin + '/api/media/' + media.id)
  assert.equal(guestMedia.status, 200)
  const publicMedia = await guestMedia.json()
  assert.equal(publicMedia.approved, undefined)
  assert.equal(publicMedia.approvalBasis, undefined)
  const venue = await create('venues', {
    title: 'Проверочная база',
    locality: 'Тест',
    description: 'Берег лесного озера',
    lodging: 'Комнаты в главном корпусе',
    meals: 'Пять приёмов пищи',
    grounds: 'Спортивная площадка и причал',
    website: 'https://example.invalid/venue',
    gallery: [media.id],
  })
  // At this point only the venue gallery holds a reference.
  const protectedFile = await fetch(origin + '/api/media/' + media.id, {
    method: 'DELETE',
    headers: { Authorization: 'JWT ' + token },
  })
  assert.equal(protectedFile.status, 409, 'Нельзя удалить файл из галереи места проведения')
  const person = await create('people', {
    slug,
    name: 'Проверочный инструктор',
    bio: 'Тест',
    portrait: media.id,
    _status: 'published',
  })
  const template = await create('programs', {
    title: 'Отдельный шаблон',
    summary: 'Программа без заездов',
    _status: 'published',
  })
  assert.match(template.slug, /^program-[a-f0-9-]+$/)
  assert.equal((await fetch(origin + '/programs/' + template.slug)).url, origin + '/sessions')
  assert.doesNotMatch(await visibleText('/sessions'), /Отдельный шаблон/)
  const program = await create('programs', {
    slug,
    title: 'Контрольная программа',
    summary: 'Вымышленная запись',
    legendTitle: 'Исследователи острова',
    legend: 'Идём по следам экспедиции.\n\nИщем старый маяк.',
    activities: [{ title: 'Школа навигации', description: 'Учимся читать карты', image: media.id }],
    notes: 'Для похода нужен фонарик.',
    cover: media.id,
    images: [media.id],
    gallery: [media.id],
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
  const first = await create('sessions', {
    ...data,
    edition: program.summary,
    accommodation: 'Размещение в летнем корпусе',
    included: 'Устаревший текст об услугах',
    includedItems: [{ text: 'Трансфер от вокзала' }, { text: 'Прокат снаряжения' }],
    loyaltyEnabled: true,
    loyaltyOffers: [
      { text: 'Скидка для братьев и сестёр' },
      { text: 'Бонус за повторную поездку' },
    ],
    discounts: 'Предложения не суммируются',
    discountUntil: day(5),
    schedule: '08:15 Завтрак у ручья\n10:30–11:45 Занятия с инструктором',
    preparation: 'Возьмите дождевик.',
    questions: [{ question: 'Где встречаемся?', answer: 'У входа в вокзал.' }],
  })
  const second = await create('sessions', {
    ...data,
    edition: 'Вторая экспедиция',
    included: 'Походное питание',
    price: 21000,
  })
  const firstPage = '/sessions/' + first.id
  const secondPage = '/sessions/' + second.id
  const updateFirst = (fields) =>
    api('PATCH', 'sessions/' + first.id, { ...fields, _status: 'published' })
  await updateFirst({ price: 15678, remainingPlaces: 21 })
  assert.match(await visibleText('/sessions'), /Осталось 21 место/)
  await updateFirst({ remainingPlaces: 0 })
  assert.doesNotMatch(await renderedHTML(firstPage), /href="https:\/\/example.invalid\/book"/)
  await updateFirst({ remainingPlaces: 4 })
  for (const path of ['/', '/sessions', '/programs', '/programs/' + slug, firstPage]) {
    assert.match(await visibleText(path), /15 678 ₽/, path)
  }
  for (const path of ['/', '/sessions']) {
    const listing = await renderedHTML(path)
    for (const href of [firstPage, secondPage]) {
      assert.equal(listing.split('href="' + href + '"').length - 1, 1, path + ' → ' + href)
    }
    assert.doesNotMatch(listing, /href="\/programs|Вымышленная запись/)
    assert.match(listing, /Контрольная программа/)
    assert.match(listing, /Вторая экспедиция/)
  }
  const trip = await renderedHTML(firstPage)
  assert.match(trip, /<h1[^>]*>Контрольная программа<\/h1>/)
  assert.match(trip, /Трансфер от вокзала[\s\S]*Прокат снаряжения/)
  assert.doesNotMatch(trip, /Устаревший текст об услугах|Комнаты в главном корпусе/)
  assert.match(trip, /Исследователи острова[\s\S]*Ищем старый маяк/)
  assert.match(trip, /Школа навигации[\s\S]*Учимся читать карты[\s\S]*Для похода нужен фонарик/)
  assert.match(trip, /class="trip-moments"[^>]*>[\s\S]*?<img\b/)
  assert.match(trip, /aria-label="Фото программы"/)
  assert.match(trip, /aria-label="Фотографии базы"/)
  assert.match(trip, /href="#venue"/)
  assert.ok(!trip.includes('href="/venues?venue=' + venue.id + '#venue-' + venue.id + '"'))
  assert.ok(!trip.includes('href="' + venue.website + '"'))
  assert.match(trip, /Берег лесного озера[\s\S]*Размещение в летнем корпусе/)
  assert.match(trip, /Пять приёмов пищи[\s\S]*Спортивная площадка и причал/)
  assert.match(trip, /08:15[\s\S]*Завтрак у ручья[\s\S]*Занятия с инструктором/)
  assert.match(trip, /Возьмите дождевик[\s\S]*Где встречаемся[\s\S]*У входа в вокзал/)
  const sibling = await visibleText(secondPage)
  assert.match(sibling, /21 000 ₽/)
  assert.match(sibling, /Походное питание/)
  assert.match(sibling, /Комнаты в главном корпусе/)
  assert.doesNotMatch(
    sibling,
    /Размещение в летнем корпусе|Трансфер от вокзала|Программа лояльности/,
  )

  // Both sessions reuse the venue, but only the first has an accommodation override.
  await api('PATCH', 'venues/' + venue.id, {
    title: 'Новое название базы',
    meals: 'Завтрак и горячий обед',
  })
  for (const path of [firstPage, secondPage, '/venues?venue=' + venue.id]) {
    const updated = await visibleText(path)
    assert.match(updated, /Новое название базы/)
    assert.match(updated, /Завтрак и горячий обед/)
    assert.doesNotMatch(updated, /Пять приёмов пищи/)
  }

  const loyalty =
    /Программа лояльности|Скидка для братьев и сестёр|Бонус за повторную поездку|Предложения не суммируются/
  assert.match(
    trip,
    /Программа лояльности[\s\S]*Скидка для братьев и сестёр[\s\S]*Бонус за повторную поездку/,
  )
  assert.match(trip, /Предложения не суммируются/)
  await updateFirst({ loyaltyEnabled: false })
  assert.doesNotMatch(await visibleText(firstPage), loyalty)
  await updateFirst({ loyaltyEnabled: true, discountUntil: day(-2) })
  assert.doesNotMatch(await visibleText(firstPage), loyalty)
  await updateFirst({ discountUntil: day(4), team: [{ person: person.id, role: 'Инструктор' }] })
  assert.match(await visibleText(firstPage), /Скидка для братьев и сестёр/)
  for (const sessionTheme of ['autumn', 'winter', 'spring', 'summer', 'neutral']) {
    const { doc } = await updateFirst({ sessionTheme })
    assert.equal(doc.season, data.season)
    const html = await renderedHTML(firstPage)
    assert.ok(html.includes('href="' + data.bookingURL + '"'))
    if (sessionTheme === 'neutral') {
      assert.doesNotMatch(html, /data-session-theme=|\/journal\/seasons\//)
    } else {
      assert.ok(html.includes('data-session-theme="' + sessionTheme + '"'))
      for (const art of [
        'scene',
        'air',
        'friend',
        'sprig',
        'canopy',
        'token',
        'pack',
        'peek',
        'map',
        'camera',
        'cabin',
        'pair',
        'gift',
        'letter',
        'breeze',
        'lamp',
        'pillow',
        'mug',
        'grove',
        'bird',
      ]) {
        const path = '/journal/seasons/' + sessionTheme + '/' + art + '.webp'
        assert.ok(html.includes(path), path)
        const asset = await fetch(origin + path)
        assert.equal(asset.status, 200, path)
        const metadata = await sharp(Buffer.from(await asset.arrayBuffer())).metadata()
        assert.equal(metadata.hasAlpha, true, path)
      }
    }
  }
  assert.doesNotMatch(await renderedHTML(secondPage), /data-session-theme=/)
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
  assert.match(await visibleText(firstPage), /Проверочный альбом/)
  assert.doesNotMatch(await visibleText(secondPage), /Проверочный альбом/)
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
  const framesURL = origin + '/photos/' + slug + '/frames'
  const draftFrames = await fetch(framesURL, { headers: { Authorization: 'JWT ' + token } })
  assert.equal((await draftFrames.json()).frames[0].caption, 'Черновая подпись')
  const guestFrames = await fetch(framesURL + '?draft=true')
  assert.equal((await guestFrames.json()).frames[0].caption, 'Опубликованная подпись')
  await checkViewerPages(slug + '-viewer')
  assert.equal((await fetch(origin + '/api/archive-entries')).status, 403)
  await updateFirst({ sessionTheme: 'autumn' })
  const withTeam = await renderedHTML(firstPage)
  assert.match(withTeam, /Команда проекта[\s\S]*Проверочный инструктор[\s\S]*Инструктор/)
  assert.ok(withTeam.includes('href="/team/' + slug + '"'))
  assert.doesNotMatch(await visibleText(secondPage), /Проверочный инструктор/)
  await create('news', {
    slug,
    program: program.id,
    title: 'Летняя новость',
    body: 'Анонс программы',
    category: 'Лето',
    publishedAt: new Date().toISOString(),
    _status: 'published',
  })
  await create('courses', {
    slug,
    title: 'Мастерская',
    remainingPlaces: 3,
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
  for (const path of ['/news', '/news/' + slug, '/photos/' + slug]) {
    const related = await renderedHTML(path)
    assert.ok(related.includes('href="' + firstPage + '"'), path)
    assert.doesNotMatch(related, /href="\/programs/)
  }
  const home = await visibleText('/')
  assert.match(
    home,
    /Ближайшие проекты[\s\S]*Наши новости[\s\S]*Летняя новость[\s\S]*Отзывы о наших проектах[\s\S]*Открытый отзыв/,
  )
  assert.doesNotMatch(home, /Скрытый отзыв|Прошедшие заезды/)
  assert.match(
    await visibleText('/sessions'),
    /Городские проекты[\s\S]*Мастерская[\s\S]*Осталось 3 места[\s\S]*Выездные проекты/,
  )
  assert.match(await visibleText('/courses/' + slug), /Осталось 3 места/)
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
  assert.match(await visibleText('/info'), /Контрольный PDF/)
  if (process.env.BROWSER_CHECK === '1') {
    const editor = { username: 'editor', password: randomUUID() }
    await create('users', { ...editor, email: 'editor-' + account.email, role: 'editor' })
    const browser = spawn(
      'python',
      ['tests/http/browser.py', origin, slug, String(first.id), day(10).slice(0, 4)],
      {
        stdio: ['pipe', 'inherit', 'inherit'],
        windowsHide: true,
      },
    )
    browser.stdin.end(JSON.stringify({ admin: account, editor }))
    const [exit] = await once(browser, 'exit')
    assert.equal(exit, 0, 'Browser checks')
  }
  await api('PATCH', 'documents/' + pdf.id, { approved: false })
  assert.doesNotMatch(await visibleText('/parents/' + slug), /Контрольный PDF/)
  assert.doesNotMatch(await visibleText('/info'), /Контрольный PDF/)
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
    '/photos/' + slug + '/frames',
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
