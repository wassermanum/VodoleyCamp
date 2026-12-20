import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import type { User } from '@/payload-types'
import { removeTestAccount } from './admin-fixture'

let db: Payload
const fixtures: User[] = []
const admins = () => db.count({ collection: 'users', where: { role: { equals: 'admin' } } })
const role = async (id: number) => (await db.findByID({ collection: 'users', id })).role
async function create(
  requested: User['role'] = 'editor',
  bootstrap = false,
  password = randomUUID(),
) {
  const account = await db.create({
    collection: 'users',
    req: bootstrap ? { payloadAPI: 'REST' } : undefined,
    data: {
      email: 'admin-' + randomUUID() + '@example.invalid',
      password,
      role: requested,
    },
  })
  fixtures.push(account)
  return account
}

beforeAll(async () => {
  db = await getPayload({ config })
  expect((await db.count({ collection: 'users' })).totalDocs).toBe(0)
})
afterEach(async () => {
  for (const account of fixtures.splice(0)) await removeTestAccount(db, account)
  expect((await db.count({ collection: 'users' })).totalDocs).toBe(0)
})
afterAll(async () => {
  await db?.destroy()
})

it('allows exactly one simultaneous first registration and leaves later editors unprivileged', async () => {
  const results = await Promise.allSettled([create('editor', true), create('editor', true)])
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find((r) => r.status === 'rejected')?.reason).toMatchObject({ status: 403 })
  expect(fixtures[0].role).toBe('admin')
  expect((await create()).role).toBe('editor')
})

it('keeps email-only accounts working and accepts an optional username for the same role', async () => {
  const adminPassword = randomUUID()
  const admin = await create('admin', false, adminPassword)
  const login = await db.login({
    collection: 'users',
    data: { email: admin.email, password: adminPassword },
  })
  expect(login.user).toMatchObject({ id: admin.id, role: 'admin' })
  const password = randomUUID()
  const editor = await db.create({
    collection: 'users',
    data: {
      email: 'editor-test-' + randomUUID() + '@example.invalid',
      username: 'campeditor',
      password,
      role: 'editor',
    },
    user: admin,
    overrideAccess: false,
  })
  fixtures.push(editor)
  expect(admin.username ?? null).toBeNull()
  for (const data of [
    { username: 'CampEditor', password },
    { email: editor.email, password },
  ]) {
    const result = await db.login({ collection: 'users', data })
    expect(result.user).toMatchObject({ id: editor.id, role: 'editor' })
  }
})

it('rejects removal of the final administrator while allowing safe account changes', async () => {
  const actor = await create()
  const access = { user: actor, overrideAccess: false }
  await expect(db.delete({ collection: 'users', id: actor.id, ...access })).rejects.toMatchObject({
    status: 409,
  })
  await expect(
    db.update({ collection: 'users', id: actor.id, data: { role: 'editor' }, ...access }),
  ).rejects.toMatchObject({ status: 409 })
  expect(await role(actor.id)).toBe('admin')
  const other = await create('admin')
  await db.update({ collection: 'users', id: actor.id, data: { role: 'editor' }, ...access })
  expect(await role(actor.id)).toBe('editor')
  await db.delete({ collection: 'users', id: actor.id, user: other, overrideAccess: false })
  expect(await role(other.id)).toBe('admin')
})

it('rolls back unsafe bulk changes and permits a bulk change that retains an admin', async () => {
  const actor = await create()
  const other = await create('admin')
  const editor = await create()
  const access = { user: actor, overrideAccess: false }
  const where = { id: { in: [actor.id, other.id, editor.id] } }
  await expect(
    db.update({ collection: 'users', where, data: { role: 'editor' }, ...access }),
  ).rejects.toMatchObject({ status: 409 })
  await expect(db.delete({ collection: 'users', where, ...access })).rejects.toMatchObject({
    status: 409,
  })
  expect((await admins()).totalDocs).toBe(2)
  expect(await role(editor.id)).toBe('editor')
  const result = await db.delete({
    collection: 'users',
    where: { id: { in: [other.id, editor.id] } },
    ...access,
  })
  expect(result.errors).toHaveLength(0)
  expect(result.docs).toHaveLength(2)
  expect(await role(actor.id)).toBe('admin')
})

it('serializes competing demotion and deletion of two different administrators', async () => {
  const first = await create()
  const second = await create('admin')
  const results = await Promise.allSettled([
    db.update({
      collection: 'users',
      id: first.id,
      user: first,
      overrideAccess: false,
      data: { role: 'editor' },
    }),
    db.delete({ collection: 'users', id: second.id, user: second, overrideAccess: false }),
  ])
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find((r) => r.status === 'rejected')?.reason).toMatchObject({ status: 409 })
  expect((await admins()).totalDocs).toBe(1)
})
