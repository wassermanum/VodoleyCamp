import { cache } from 'react'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import { siteURL } from './site'

export const editorPreview =
  process.env.SITE_EDITOR_PREVIEW === '1' &&
  process.env.SITE_MODE === 'staging' &&
  process.env.TRIAL_BUILD !== '1' &&
  (['127.0.0.1', 'localhost', '[::1]'].includes(siteURL.hostname) ||
    (siteURL.protocol === 'https:' && process.env.STAGING_PREVIEW_ORIGIN === siteURL.origin))

// Request-local, using the editor's normal Payload session and permissions.
// Public APIs, indexing and legacy redirects continue to use published records.
export const reader = cache(async () => {
  const anonymous = { draft: false, overrideAccess: false, user: null } as const
  if (!editorPreview) return anonymous
  const h = await headers()
  if (h.get('host') !== siteURL.host) return anonymous
  const { user } = await (await getPayload({ config })).auth({ headers: h })
  if (!user || (user.role !== 'editor' && user.role !== 'admin')) return anonymous
  return { draft: true, overrideAccess: false, user } as const
})
