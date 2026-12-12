import type { MetadataRoute } from 'next'
import { live, siteURL } from '@/lib/content/site'
export const dynamic = 'force-dynamic'
export default function robots(): MetadataRoute.Robots {
  if (!live) return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/preview/', '/health'] },
    sitemap: new URL('/sitemap.xml', siteURL).href,
  }
}
