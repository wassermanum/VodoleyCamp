import { createHash } from 'node:crypto'

type Row = Record<string, unknown>
export const digest = (data: unknown) =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex')

// Rebuild the input shape in its original key order. Payload gives array elements
// generated IDs and optional properties even when the author supplied neither.
function managed(current: unknown, shape: unknown, arrayItem = false): unknown {
  if (Array.isArray(shape) && Array.isArray(current)) {
    return current.map((item, index) => managed(item, shape[index] ?? shape[0], true))
  }
  if (current && shape && typeof shape === 'object' && typeof current === 'object') {
    const row = current as Row
    const keys = Object.keys(shape)
    if (arrayItem) {
      for (const [k, v] of Object.entries(row)) {
        if (k !== 'id' && !keys.includes(k) && v != null) keys.push(k)
      }
    }
    return Object.fromEntries(keys.map((k) => [k, managed(row[k], (shape as Row)[k])]))
  }
  return current
}

export function importState(
  existing: { importDigest?: string | null } | undefined,
  source: object,
) {
  if (!existing) return 'new'
  const sameSource = existing.importDigest === digest(source)
  const sameRecord = existing.importDigest === digest(managed(existing, source))
  if (!sameRecord) return sameSource ? 'edited' : 'conflict'
  return sameSource ? 'unchanged' : 'changed'
}

export function requireLocalDatabase(connection: string | undefined) {
  const url = new URL(connection ?? '')
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    ['host', 'hostaddr', 'service'].some((key) => url.searchParams.has(key))
  ) {
    throw new Error('Для переноса нужна локальная база PostgreSQL.')
  }
  return url
}
