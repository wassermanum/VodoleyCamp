import type { Media } from '@/payload-types'

// Keep media records (and their editorial metadata) on the server.
export type ViewerFrame = {
  src: string
  alt: string
  caption?: string
  ratio?: number
}

export type ViewerAlbum = { slug: string; page: number; pageSize: number; total: number }

export function viewerFrame(
  file?: Media | number | null,
  caption?: string | null,
): ViewerFrame | null {
  if (!file || typeof file === 'number' || !file.url) return null
  return {
    src: file.sizes?.large?.url || file.url,
    alt: file.alt || 'Фотография',
    caption: caption?.trim() || undefined,
    ratio: file.width && file.height ? file.width / file.height : undefined,
  }
}
