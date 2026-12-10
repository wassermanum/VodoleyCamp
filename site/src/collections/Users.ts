import type { CollectionConfig } from 'payload'
import { admin } from '../access/content'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Сотрудник', plural: 'Сотрудники' },
  auth: true,
  admin: { useAsTitle: 'email' },
  access: {
    create: admin,
    delete: admin,
    read: ({ req }) =>
      req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) =>
      req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === 'create' && !req.user) {
          const { totalDocs } = await req.payload.count({ collection: 'users', req })
          if (totalDocs === 0) data.role = 'admin'
        }
        return data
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
    },
  ],
}
