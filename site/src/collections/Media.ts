import { guardUpload, protectUpload, replacementGuide } from './guards'
import path from 'node:path'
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
    beforeOperation: [protectUpload],
    beforeDelete: [guardUpload],
  },
  upload: {
    // Process the full-size file as well as derivatives. Without Sharp options
    // Payload can copy the original JPEG, including EXIF location, unchanged.
    constructorOptions: { failOn: 'warning' },
    withMetadata: false,
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      return headers
    },
    staticDir: path.resolve(process.env.LOCAL_STORAGE_ROOT || '.', 'media'),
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
    {
      name: 'kind',
      type: 'select',
      label: 'Вид изображения',
      defaultValue: 'photo',
      options: [
        { value: 'photo', label: 'Репортажное фото' },
        { value: 'illustration', label: 'Иллюстрация' },
      ],
    },
    {
      name: 'approvalBasis',
      type: 'textarea',
      label: 'Основание для публикации фото (внутреннее)',
      access: { read: ({ req }) => Boolean(req.user) },
      validate: (v: string | undefined | null, { siblingData }) => {
        const file = siblingData as { kind?: string; approved?: boolean }
        return (
          file.kind !== 'photo' ||
          !file.approved ||
          Boolean(v?.trim()) ||
          'Укажите основание для публикации фотографии.'
        )
      },
    },
    {
      name: 'alt',
      type: 'text',
      label: 'Описание фотографии',
      required: true,
      admin: { description: replacementGuide },
    },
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
