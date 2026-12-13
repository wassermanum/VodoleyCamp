import { NextResponse, type NextRequest } from 'next/server'
import { lookup } from './lib/legacy/lookup'

export function proxy(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next()
  const url = new URL(request.url)
  const path = url.pathname
  if (path === '/legacy-route') return new Response(null, { status: 404 })
  if (!lookup(path)) return NextResponse.next()

  // Never send keys, IDs or untrusted target URLs from the request to Payload.
  url.pathname = '/legacy-route'
  url.search = ''
  // App Router may expose the original query to the destination after a rewrite.
  // Set a fresh request header instead, regardless of visitor-supplied values.
  const headers = new Headers(request.headers)
  headers.set('x-vodoley-path', path)
  return NextResponse.rewrite(url, { request: { headers } })
}

export const config = { matcher: ['/((?!_next/|api/|admin/).*)'] }
