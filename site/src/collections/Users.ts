import { APIError, type CollectionConfig, type PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { admin } from '../access/content'

async function usersTransaction(req: PayloadRequest) {
  const id = await req.transactionID
  const adapter = req.payload.db
  const tx = id && (adapter.sessions?.[String(id)]?.db as typeof adapter.drizzle | undefined)
  if (!tx) throw new APIError('Для изменения сотрудников нужна транзакция.', 409)
  return tx
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Сотрудник', plural: 'Сотрудники' },
  auth: {
    loginWithUsername: {
      allowEmailLogin: true,
      requireEmail: true,
      requireUsername: false,
    },
  },
  admin: {
    useAsTitle: 'email',
    group: 'Управление',
    hidden: ({ user }) => user?.role !== 'admin',
    defaultColumns: ['email', 'username', 'role', 'updatedAt'],
    description:
      'Редактор работает с материалами сайта. Администратор также управляет сотрудниками, настройками, документами и видеофайлами.',
  },
  access: {
    create: admin,
    delete: admin,
    read: ({ req }) =>
      req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) =>
      req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
  },
  hooks: {
    beforeOperation: [
      async ({ operation, req }) => {
        if (!['create', 'update', 'delete', 'updateByID', 'deleteByID'].includes(operation)) return
        // Serialize competing account changes across application instances, even at bootstrap.
        const tx = await usersTransaction(req)
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('vodoley.users.roles'))`)
      },
    ],
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === 'create' && !req.user) {
          const { totalDocs } = await req.payload.count({ collection: 'users', req })
          if (totalDocs === 0) data.role = 'admin'
          else if (req.payloadAPI !== 'local')
            throw new APIError('Первый сотрудник уже зарегистрирован.', 403)
        }
        return data
      },
    ],
    afterOperation: [
      async ({ operation, req, result }) => {
        // Bulk operations may run per-document hooks concurrently. Check the combined
        // result inside Payload's transaction, before it commits any of those changes.
        if (operation === 'delete' || operation === 'update') {
          if (!result.docs.length) return result
        } else if (operation !== 'deleteByID' && operation !== 'updateByID') return result
        const tx = await usersTransaction(req)
        const { rows } = await tx.execute(sql`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
        if (!rows.length)
          throw new APIError('В системе должен остаться хотя бы один администратор.', 409)
        return result
      },
    ],
  },
  fields: [
    {
      name: 'role',
      label: 'Роль',
      type: 'select',
      required: true,
      defaultValue: 'editor',
      options: [
        { label: 'Администратор', value: 'admin' },
        { label: 'Редактор', value: 'editor' },
      ],
      access: { update: ({ req }) => req.user?.role === 'admin' },
      admin: {
        description:
          'Для повседневной работы с проектами, новостями и фотографиями выберите роль «Редактор».',
      },
    },
  ],
}
