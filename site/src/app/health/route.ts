import config from '@payload-config'
import { getPayload } from 'payload'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    const db = await getPayload({ config })
    await db.find({
      collection: 'programs',
      limit: 1,
      depth: 0,
      select: { slug: true },
      overrideAccess: false,
    })
    return Response.json({ ready: true })
  } catch {
    return Response.json({ ready: false }, { status: 503 })
  }
}
