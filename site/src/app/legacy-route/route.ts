import { getPayload } from 'payload'
import config from '@payload-config'
import { lookup } from '@/lib/legacy/lookup'
import { resolveLegacy } from '@/lib/legacy/resolve'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const source = request.headers.get('x-vodoley-path')
  const rule = source && lookup(source)
  const target = rule && (await resolveLegacy(await getPayload({ config }), rule))
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  if (!target) return new Response(null, { status: 404, headers })
  headers.set('Location', target)
  return new Response(null, { status: 307, headers })
}
