import { getPayload } from 'payload'
import config from '../../src/payload.config'
import { removeTestAccount } from '../int/admin-fixture'

const [, , rawID, email] = process.argv
if (
  !new URL(process.env.DATABASE_URL || '').pathname.endsWith('_test') ||
  !email.startsWith('http-')
)
  throw Error('Нужна одноразовая учётная запись HTTP-теста.')

const payload = await getPayload({ config })
try {
  await removeTestAccount(payload, { id: Number(rawID), email })
} finally {
  await payload.destroy()
}
