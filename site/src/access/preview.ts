import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Access, CollectionAfterReadHook, PayloadRequest, Where } from 'payload'

const localHosts = ['127.0.0.1', 'localhost', '[::1]']
const archiveName = /^vdc-.+-[a-f0-9]{64}\.[a-z0-9]+$/i
type FileLink = { url?: string; filename?: string }

// Only the explicitly configured staging host can serve a preview. Neither
// the request query nor a cookie can enable it on the production site.
export function previewHost(host: unknown) {
  if (
    typeof host !== 'string' ||
    process.env.SITE_MODE !== 'staging' ||
    process.env.TRIAL_BUILD === '1'
  )
    return false
  const site = new URL(process.env.SITE_URL || 'http://localhost:3000')
  if (localHosts.includes(site.hostname)) {
    const port = site.port ? ':' + site.port : ''
    return localHosts.some((name) => host === name + port)
  }
  return (
    site.protocol === 'https:' &&
    process.env.STAGING_PREVIEW_ORIGIN === site.origin &&
    host === site.host
  )
}

// Passed by the server-side page reader only. REST and GraphQL retain their
// normal guest permissions, even when the demo is enabled.
export function guestRead(req: PayloadRequest) {
  return (
    req.payloadAPI === 'local' &&
    process.env.SITE_GUEST_PREVIEW === '1' &&
    previewHost(req.context.guestPreviewHost)
  )
}

function signature(collection: string, filename: string, until: string) {
  return createHmac('sha256', process.env.PAYLOAD_SECRET!)
    .update(JSON.stringify(['guest-preview', process.env.SITE_URL, collection, filename, until]))
    .digest('base64url')
}

// The browser fetches files separately. Give it a link to this particular
// file or rendition, without granting access to the rest of the library.
export const previewFileLinks: CollectionAfterReadHook = ({ collection, req, doc }) => {
  if (!guestRead(req)) return doc
  // Payload's filename filter is a substring search. Only sign the exact
  // archive naming scheme. Ordinary public uploads keep their normal URL.
  if (!archiveName.test(doc.filename)) {
    if (collection.slug !== 'media' && !doc.approved) return { id: doc.id }
    return doc
  }
  const until = String(Math.floor(Date.now() / 1000) + 86400)
  const link = (file: FileLink) => {
    if (!file?.filename || !file.url) return
    const url = new URL(file.url, req.payload.config.serverURL)
    url.searchParams.set('until', until)
    url.searchParams.set('preview', signature(collection.slug, file.filename, until))
    file.url = url.pathname + url.search
  }
  link(doc)
  for (const size of Object.values<FileLink>(doc.sizes ?? {})) link(size)
  return doc
}

export const readUpload =
  (collection: 'media' | 'documents' | 'clips'): Access =>
  ({ req, isReadingStaticFile, data }): true | Where => {
    if (req.user) return true
    const approved = { approved: { equals: true } }
    if (guestRead(req)) {
      // Imported files were stored with a vdc- prefix and publication disabled.
      // Keep unrelated private documents and clips out of the guest view.
      return { or: [approved, { filename: { contains: 'vdc-' } }] }
    }
    if (
      isReadingStaticFile &&
      process.env.SITE_GUEST_PREVIEW === '1' &&
      previewHost(req.headers.get('host')) &&
      typeof data?.filename === 'string'
    ) {
      const until = req.searchParams.get('until') ?? ''
      const token = req.searchParams.get('preview') ?? ''
      if (
        /^\d{10}$/.test(until) &&
        Number(until) > Date.now() / 1000 &&
        /^[\w-]{43}$/.test(token)
      ) {
        const expected = signature(collection, data.filename, until)
        if (timingSafeEqual(Buffer.from(token), Buffer.from(expected)))
          return { id: { exists: true } }
      }
    }
    return approved
  }
