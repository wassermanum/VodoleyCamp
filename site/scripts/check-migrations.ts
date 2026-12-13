import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { migrations } from '../src/migrations'
import { sql } from '@payloadcms/db-postgres'
if (!new URL(process.env.DATABASE_URL || '').pathname.endsWith('_test'))
  throw Error('Use a disposable _test database.')
const payload = await getPayload({ config })
// Exercise the reviewed SQL inside a transaction. No schema or migration log changes survive.
const rollback = new Error('rollback after test')
try {
  const before = await payload.count({ collection: 'programs' })
  await payload.db.drizzle
    .transaction(async (tx) => {
      // Each migration consists of SQL statements only. No external hooks run in this test.
      const args = { db: tx, payload, req: {} } as unknown as Parameters<
        (typeof migrations)[number]['up']
      >[0]
      for (const m of [...migrations].reverse()) {
        console.log('down', m.name)
        await m.down(args)
      }
      for (const m of migrations) {
        console.log('up', m.name)
        await m.up(args)
      }
      await tx.execute(
        sql`select version_venue_title, version_session_theme from _sessions_v limit 1`,
      )
      await tx.execute(sql`select session_theme from sessions limit 1`)
      await tx.execute(sql`select version_archived from _programs_v limit 1`)
      await tx.execute(sql`select archived from programs limit 1`)
      throw rollback
    })
    .catch((e) => {
      if (e !== rollback) throw e
    })
  if ((await payload.count({ collection: 'programs' })).totalDocs !== before.totalDocs)
    throw Error('Test rollback failed')
  console.log('OK: all migrations, both directions, transaction rolled back')
} finally {
  await payload.destroy()
}
