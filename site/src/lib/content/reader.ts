import { cache } from 'react'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import { previewHost } from '@/access/preview'
import { siteURL } from './site'

export const editorPreview = process.env.SITE_EDITOR_PREVIEW === '1' && previewHost(siteURL.host)
export const guestPreview = process.env.SITE_GUEST_PREVIEW === '1' && previewHost(siteURL.host)

// Guest previews have no staff identity. Only the server-side page reads carry the context.
// Public APIs, indexing and legacy redirects continue to use published records.
export const reader = cache(async () => {
  const anonymous = { draft: false, overrideAccess: false, user: null } as const
  if (!editorPreview && !guestPreview) return anonymous
  const h = await headers()
  const host = h.get('host')
  if (!previewHost(host)) return anonymous
  if (guestPreview)
    return { ...anonymous, draft: true, context: { guestPreviewHost: host } } as const
  const { user } = await (await getPayload({ config })).auth({ headers: h })
  if (!user || (user.role !== 'editor' && user.role !== 'admin')) return anonymous
  return { draft: true, overrideAccess: false, user } as const
})
