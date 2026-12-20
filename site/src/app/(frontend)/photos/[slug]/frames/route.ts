import { pageNumber } from '@/lib/content/catalog'
import { albumItems, albumPageSize, getAlbum } from '@/lib/content/photos'
import { viewerFrame } from '@/lib/content/viewer'

export const dynamic = 'force-dynamic'

// Draft captions and signed image URLs are specific to the requesting reader.
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const values = new URL(request.url).searchParams.getAll('page')
  const page = pageNumber(values[0])
  if (values.length > 1 || (values.length && String(page) !== values[0]))
    return new Response(null, { status: 400, headers })

  const album = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? await getAlbum(slug) : null
  if (!album) return new Response(null, { status: 404, headers })

  const { docs, totalDocs } = await albumItems(album.id, page)
  if (!docs.length) return new Response(null, { status: 404, headers })
  return Response.json(
    {
      frames: docs.map(({ file, caption }) => viewerFrame(file, caption)),
      page,
      total: totalDocs,
      pageSize: albumPageSize,
    },
    { headers },
  )
}
