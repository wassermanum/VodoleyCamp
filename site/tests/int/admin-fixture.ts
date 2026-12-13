import type { Payload } from 'payload'
import type { User } from '@/payload-types'

// The last account cannot be removed through the application. Tear down only an
// exact disposable fixture with the DB adapter, outside the application hooks.
export async function removeTestAccount(
  payload: Payload,
  { id, email }: Pick<User, 'id' | 'email'>,
) {
  if (
    !new URL(process.env.DATABASE_URL || '').pathname.endsWith('_test') ||
    !Number.isSafeInteger(id) ||
    !/^(?:admin|http|test|editor-test)-[a-f\d-]{36}@example\.invalid$/.test(email)
  )
    throw Error('Нужны отдельная тестовая база и созданная тестом учётная запись.')
  await payload.db.deleteOne({
    collection: 'users',
    where: { and: [{ id: { equals: id } }, { email: { equals: email } }] },
    returning: false,
  })
}
