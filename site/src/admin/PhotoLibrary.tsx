import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import Link from 'next/link'
import { PhotoPicker } from './PhotoPicker'

export function PhotoLibrary({
  initPageResult,
  params,
  searchParams,
  viewType,
}: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = initPageResult
  if (!req.user) return null
  return (
    <DefaultTemplate
      req={req}
      payload={req.payload}
      user={req.user}
      i18n={req.i18n}
      params={params}
      searchParams={searchParams}
      viewType={viewType}
      visibleEntities={visibleEntities}
      permissions={permissions}
      locale={locale}
    >
      <main className="camp-desk">
        <div className="camp-intro">
          <h1>Медиатека</h1>
          <div className="camp-row">
            <Link className="camp-button" href="/admin/collections/media">
              Открыть таблицу
            </Link>
            <Link className="camp-button" href="/admin/collections/albums/create">
              Новый альбом
            </Link>
          </div>
        </div>
        <PhotoPicker library />
      </main>
    </DefaultTemplate>
  )
}
