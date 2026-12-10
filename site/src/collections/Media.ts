import type { CollectionConfig } from 'payload'
import { admin, staff } from '../access/content'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Фото', plural: 'Медиатека' },
  access: {
    create: staff,
    update: staff,
    delete: admin,
    read: ({ req }) => (req.user ? true : { approved: { equals: true } }),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'update' && req.file && req.user?.role !== 'admin') data.approved = false
        return data
      },
    ],
  },
  upload: {
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      return headers
    },
    staticDir: 'media',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    focalPoint: true,
    adminThumbnail: 'thumbnail',
    imageSizes: [
      { name: 'thumbnail', width: 360 },
      { name: 'card', width: 800 },
      { name: 'large', width: 1600 },
    ],
  },
  fields: [
    { name: 'alt', type: 'text', label: 'Описание фотографии', required: true },
    { name: 'source', type: 'text', label: 'Источник', required: true },
    {
      name: 'approved',
      type: 'checkbox',
      label: 'Разрешено публиковать',
      defaultValue: false,
      access: {
        create: ({ req }) => req.user?.role === 'admin',
        update: ({ req }) => req.user?.role === 'admin',
      },
    },
  ],
}
