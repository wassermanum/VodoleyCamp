import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@payload-config'
import { pageNumber } from '@/lib/content/catalog'
import { Gallery } from '../../../photos/gallery'
import { PageHead } from '../../../journal'
import { recordID } from '../../../query'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default async function AlbumPreview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { id } = await params
  if (!recordID(id)) notFound()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()
  const {
    docs: [album],
  } = await payload.find({
    collection: 'albums',
    where: { id: { equals: Number(id) } },
    draft: true,
    depth: 0,
    limit: 1,
    user,
    overrideAccess: false,
  })
  if (!album) notFound()
  const page = pageNumber((await searchParams).page)
  const photos = album.photos || []
  const rows = photos.slice((page - 1) * 24, page * 24)
  const ids = rows
    .map((row) => (typeof row.file === 'object' ? row.file?.id : row.file))
    .filter(Boolean)
  const files = ids.length
    ? (
        await payload.find({
          collection: 'media',
          user,
          overrideAccess: false,
          where: { id: { in: ids } },
          depth: 0,
          limit: 24,
        })
      ).docs
    : []
  const byID = new Map(files.map((f) => [f.id, f]))
  return (
    <>
      <aside className="preview-notice">
        <strong>Предпросмотр для редактора</strong>
        <p>Изменения в альбоме увидят посетители после публикации.</p>
        <Link href={'/admin/collections/albums/' + album.id}>Вернуться к редактированию</Link>
      </aside>
      <PageHead
        title={[album.title || 'Альбом', album.year].filter(Boolean).join(' · ')}
        art="twig"
        back="/photos"
        backLabel="Фотодневник"
      />
      {album.description && <p>{album.description}</p>}
      <Gallery
        preview
        rows={rows.map((row) => ({
          ...row,
          file: byID.get(typeof row.file === 'object' ? row.file?.id : row.file),
        }))}
      />
      {page > 1 && <Link href={'?page=' + (page - 1)}>Предыдущие фотографии</Link>}{' '}
      {page * 24 < photos.length && <Link href={'?page=' + (page + 1)}>Следующие фотографии</Link>}
    </>
  )
}
