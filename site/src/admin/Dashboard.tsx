import Link from 'next/link'
import type { AdminViewServerProps, PayloadRequest } from 'payload'
import { projectPeriod, courseTitle, localDay, validPeriod } from '../lib/content/calendar'
import { sessionDetails, sessionTitle } from '../lib/content/catalog'
import { CampIcon } from './Identity'
import { PhotoInbox } from './PhotoInbox'
import { ProjectTable, type Row } from './ProjectTable'

const createActions = [
  ['sessions', 'Смена или выезд', 'M3 19 10 5l7 14H3Zm11-9 2-4 6 13h-5M8 19l2-5 2 5'],
  ['courses', 'Городской проект', 'M4 20V4h10v16M14 9h6v11M2 20h20M8 8h2M8 12h2M8 16h2'],
  ['news', 'Новость', 'M4 5h14v14a2 2 0 0 0 4 0V9h-4M4 5v14a2 2 0 0 0 2 2h14M8 9h6m-6 4h6m-6 4h3'],
  ['albums', 'Фотоальбом', 'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15 8h.1'],
] as const

async function projects(req: PayloadRequest) {
  const now = new Date()
  const common = { req, user: req.user, overrideAccess: false, draft: true, depth: 1, limit: 12 }
  const [shifts, courses] = await Promise.all([
    req.payload.find({
      ...common,
      collection: 'sessions',
      sort: ['startDay', 'plannedYear', 'id'],
      where: {
        and: [
          { enrollment: { not_equals: 'cancelled' } },
          {
            or: [
              {
                endDay: {
                  greater_than_equal: new Date(now.getTime() - 86400000).toISOString().slice(0, 10),
                },
              },
              {
                plannedYear: {
                  greater_than_equal: Number(localDay(now, 'Europe/Moscow').slice(0, 4)),
                },
              },
            ],
          },
        ],
      },
      select: {
        program: true,
        edition: true,
        startDay: true,
        endDay: true,
        plannedYear: true,
        timeZone: true,
        season: true,
        price: true,
        remainingPlaces: true,
        enrollment: true,
        _status: true,
        updatedAt: true,
      },
      populate: { programs: { title: true, summary: true, archived: true } },
    }),
    req.payload.find({
      ...common,
      collection: 'courses',
      depth: 0,
      sort: ['sortOrder', 'title', 'id'],
      select: {
        title: true,
        period: true,
        fee: true,
        remainingPlaces: true,
        _status: true,
        updatedAt: true,
      },
    }),
  ])
  const rows: Row[] = []
  for (const s of shifts.docs) {
    if (
      !s.program ||
      typeof s.program !== 'object' ||
      s.program.archived ||
      !s.timeZone ||
      !validPeriod(s)
    )
      continue
    const details = sessionDetails(s, now)
    if (details.past) continue
    rows.push({
      id: s.id,
      collection: 'sessions',
      title: sessionTitle(s),
      period: projectPeriod(s),
      cost: s.price,
      places: s.remainingPlaces,
      draft: s._status !== 'published',
      updatedAt: s.updatedAt,
      full: s.enrollment === 'full',
    })
  }
  for (const c of courses.docs)
    rows.push({
      id: c.id,
      collection: 'courses',
      title: courseTitle(c),
      period: c.period || 'Даты уточняются',
      cost: c.fee,
      places: c.remainingPlaces,
      draft: c._status !== 'published',
      updatedAt: c.updatedAt,
    })
  return rows
}

async function Management({ req }: { req: PayloadRequest }) {
  if (req.user?.role !== 'admin') return null
  const queues = await Promise.all(
    (['media', 'reviews', 'documents', 'clips'] as const).map(async (collection) => {
      const { totalDocs } = await req.payload.count({
        collection,
        req,
        user: req.user,
        overrideAccess: false,
        where: { approved: { equals: false } },
      })
      return { collection, totalDocs }
    }),
  )
  const names = {
    media: 'Фотографии',
    reviews: 'Отзывы',
    documents: 'Документы',
    clips: 'Видеофайлы',
  }
  return (
    <>
      <section className="camp-box">
        <h2>Без допуска к публикации</h2>
        <ul className="camp-menu">
          {queues.map(({ collection, totalDocs }) => (
            <li key={collection}>
              <Link
                href={'/admin/collections/' + collection + '?where[and][0][approved][equals]=false'}
              >
                {names[collection]} <strong>{totalDocs.toLocaleString('ru-RU')}</strong>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="camp-box">
        <h2>Управление сайтом</h2>
        <ul className="camp-menu">
          <li>
            <Link href="/admin/collections/users">Сотрудники и роли</Link>
          </li>
          <li>
            <Link href="/admin/globals/site-settings">Контакты и меню</Link>
          </li>
          <li>
            <Link href="/admin/collections/archive-entries">Архив старого сайта</Link>
          </li>
        </ul>
      </section>
    </>
  )
}

export async function Dashboard({ initPageResult: { req } }: AdminViewServerProps) {
  if (!req.user) return null
  const manager = req.user.role === 'admin'
  const rows = await projects(req)
  return (
    <div className="camp-desk">
      <div className="camp-intro">
        <div>
          <div className="camp-role">
            <CampIcon />
            Водолей · {manager ? 'Администратор' : 'Редактор'}
          </div>
          <h1>Рабочий стол</h1>
        </div>
        <a className="camp-button" href="/" target="_blank" rel="noopener noreferrer">
          Открыть сайт
        </a>
      </div>
      <section aria-labelledby="create-heading">
        <h2 id="create-heading">Создать</h2>
        <div className="camp-actions">
          {createActions.map(([slug, name, icon]) => (
            <Link href={'/admin/collections/' + slug + '/create'} key={slug}>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={icon} />
              </svg>
              {name}
            </Link>
          ))}
        </div>
      </section>
      <div className="camp-layout">
        <div>
          <ProjectTable rows={rows} />
          <section className="camp-box">
            <h2>Материалы сайта</h2>
            <ul className="camp-menu camp-folders">
              <li>
                <Link href="/admin/globals/homepage">Главная и «О нас»</Link>
              </li>
              <li>
                <Link href="/admin/collections/news">Новости</Link>
              </li>
              <li>
                <Link href="/admin/collections/people">Наша команда</Link>
              </li>
              <li>
                <Link href="/admin/collections/reviews">Отзывы</Link>
              </li>
              <li>
                <Link href="/admin/collections/pages">Страницы и памятки</Link>
              </li>
              <li>
                <Link href="/admin/collections/albums">Фотоальбомы</Link>
              </li>
            </ul>
          </section>
          <details className="camp-help">
            <summary>Как подготовить новую смену</summary>
            <ol>
              <li>
                Выберите готовую <Link href="/admin/collections/programs">программу</Link> и{' '}
                <Link href="/admin/collections/venues">базу</Link> или добавьте их. Эти сведения
                общие для нескольких смен.
              </li>
              <li>
                Откройте <Link href="/admin/collections/sessions/create">новую смену</Link>. Укажите
                сезон и даты. Для анонса без дат достаточно года и сезона.
              </li>
              <li>
                Сохраните черновик и откройте предпросмотр. Опубликуйте программу до смены. Если
                добавили фото, проверьте разрешение на их показ.
              </li>
            </ol>
          </details>
        </div>
        <div>
          <PhotoInbox manager={manager} />
          {manager && <Management req={req} />}
        </div>
      </div>
    </div>
  )
}
