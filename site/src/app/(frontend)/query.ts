// Only retain recognized, single-valued filters when creating links or canonical URLs.
export function yearValue(value?: string) {
  return typeof value === 'string' && /^[1-9]\d{3}$/.test(value) ? Number(value) : undefined
}

export function ageValue(value?: string) {
  return typeof value === 'string' && /^\d{1,2}$/.test(value) ? Number(value) : undefined
}

export function recordID(value?: string) {
  return typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647
    ? Number(value)
    : undefined
}

export function listURL(path: string, values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [field, value] of Object.entries(values)) {
    if (value === undefined || value === '') continue
    if ((field === 'page' || field === 'archive') && value === 1) continue
    query.set(field, String(value))
  }
  return query.size ? path + '?' + query.toString() : path
}
