import type { CollectionConfig, Field } from 'payload'
import path from 'node:path'
import { admin } from '../access/content'
import { previewFileLinks, readUpload } from '../access/preview'
import { guardUpload, protectUpload, replacementGuide } from './guards'

export const imagesField = (): Field => ({
  type: 'upload',
  name: 'images',
  relationTo: 'media',
  hasMany: true,
  label: 'Фотографии и иллюстрации',
})

// Preserve the source apart from editable content. It must never be rendered as HTML.
export const ArchiveEntries: CollectionConfig = {
  slug: 'archive-entries',
  labels: { singular: 'Источник', plural: 'Архив старого сайта' },
  admin: { hidden: true, useAsTitle: 'title' },
  access: { read: admin, create: () => false, update: () => false, delete: () => false },
  fields: [
    { type: 'text', name: 'source', label: 'Исходный путь', unique: true, required: true },
    { type: 'text', name: 'title', label: 'Заголовок', required: true },
    { type: 'text', name: 'kind', label: 'Тип материала', required: true },
    { type: 'textarea', name: 'body', label: 'Текст источника', maxLength: 500000 },
    {
      type: 'json',
      name: 'details',
      label: 'Структура, связи и исходные идентификаторы',
      required: true,
    },
    { type: 'text', name: 'checksum', label: 'SHA-256', required: true },
  ],
}

export const Clips: CollectionConfig = {
  slug: 'clips',
  labels: { singular: 'Видеофайл', plural: 'Видеофайлы' },
  admin: {
    useAsTitle: 'title',
    group: 'Файлы и альбомы',
    hidden: ({ user }) => user?.role !== 'admin',
  },
  access: {
    create: admin,
    update: admin,
    delete: admin,
    read: readUpload('clips'),
  },
  hooks: {
    beforeOperation: [protectUpload],
    beforeDelete: [guardUpload],
    afterRead: [previewFileLinks],
  },
  upload: {
    staticDir: path.resolve(process.env.LOCAL_STORAGE_ROOT || '.', 'uploads/clips'),
    mimeTypes: ['video/mp4'],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Название',
      required: true,
      admin: { description: replacementGuide },
    },
    { name: 'approved', type: 'checkbox', label: 'Разрешено публиковать', defaultValue: false },
  ],
}
