import { expect, it } from 'vitest'
import { digest, importState, requireLocalDatabase } from '../../scripts/lib/import-state'

it('separates incoming changes from editor changes and preserves Payload row IDs', () => {
  const incoming = { title: 'А', activities: [{ title: 'Б' }] }
  const found = {
    title: 'А',
    importDigest: digest(incoming),
    activities: [{ id: '12', title: 'Б', image: null }],
  }
  expect(importState(undefined, incoming)).toBe('new')
  expect(importState(found, incoming)).toBe('unchanged')
  expect(importState(found, { ...incoming, title: 'В' })).toBe('changed')
  const edited = { ...found, title: 'Г' }
  expect(importState(edited, incoming)).toBe('edited')
  expect(importState(edited, { ...incoming, title: 'В' })).toBe('conflict')
  found.activities[0].title = 'Новое'
  expect(importState(found, incoming)).toBe('edited')
})

it('refuses remote imports and driver host overrides', () => {
  expect(() => requireLocalDatabase('postgresql://db.example.org/staging')).toThrow()
  expect(() => requireLocalDatabase('postgresql://localhost/test?host=db.example.org')).toThrow()
  expect(requireLocalDatabase('postgresql://127.0.0.1/test').pathname).toBe('/test')
})
