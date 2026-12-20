import { guardUpload, protectUpload } from './guards'
import path from 'node:path'
import {
  ValidationError,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type FieldAccess,
  type TextFieldSingleValidation,
} from 'payload'
import { admin, staff } from '../access/content'
import type { Media as ImageRecord } from '../payload-types'

const source = 'Медиатека лагеря «Водолей»'
const fallback = 'Фото лагеря «Водолей»'
const administrator: FieldAccess = ({ req }) => req.user?.role === 'admin'
const managed = { create: administrator, update: administrator }

// The form (including bulk upload) validates before it has sent the file.
// On submit, prepareImage has already filled the caption.
const captionValidation: TextFieldSingleValidation = (value, { event }) =>
  event === 'onChange' || Boolean(value?.trim()) || 'Укажите описание фотографии.'

// Use the original human-readable basename, before Payload's deduplication
// suffix. Never turn directory names, camera identifiers or import keys into alt text.
export function photoDescription(filename?: string) {
  const stem = path.win32
    .parse(filename || '')
    .name.normalize('NFC')
    .trim()
  if (
    /^(?:vdc|img|dsc[f_n]?|pxl|dcim|image|photo|фото|скриншот|screenshot|file|whatsapp|telegram)[-_\s]*\d/i.test(
      stem,
    ) ||
    /^vdc[-_]/i.test(stem) ||
    /[^\p{L}\d ._()\-–—«»]/u.test(stem)
  )
    return fallback
  const label = stem
    .replace(/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}/gi, '')
    .replace(/[a-f\d]{8,}|\d{2,5}[xх]\d{2,5}|\d{5,}/gi, '')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (
    !/\p{L}{3}/u.test(label) ||
    label.length > 120 ||
    /[a-z\d]{18,}|^(?:img|dsc|image|photo|фото|file|файл|без названия|untitled)(?:\s*\(\d+\))?$/i.test(
      label,
    )
  )
    return fallback
  return label[0].toLocaleUpperCase('ru') + label.slice(1)
}

// Field visibility only controls the form. Check the effective document after
// Payload applies field permissions, including for partial and bulk updates.
const prepareImage: CollectionBeforeChangeHook<ImageRecord> = ({
  data,
  req,
  originalDoc,
  operation,
}) => {
  const previous = operation === 'update' ? originalDoc : undefined
  if (typeof data.alt !== 'string' || !data.alt.trim())
    data.alt = photoDescription(req.file?.name || previous?.filename || data.filename || undefined)
  else data.alt = data.alt.trim()
  if (typeof data.source !== 'string' || !data.source.trim())
    data.source = previous?.source || source
  if (!data.kind) data.kind = 'photo'
  if (
    data.approved &&
    data.kind !== 'illustration' &&
    (typeof data.approvalBasis !== 'string' || !data.approvalBasis.trim())
  )
    throw new ValidationError({
      collection: 'media',
      req,
      errors: [{ path: 'approvalBasis', message: 'Укажите основание для публикации фотографии.' }],
    })
  return data
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Фото', plural: 'Медиатека' },
  admin: {
    group: 'Файлы и альбомы',
    useAsTitle: 'alt',
    defaultColumns: ['alt', 'approved', 'createdAt'],
    listSearchableFields: ['alt', 'filename'],
    description:
      'Выберите одно или несколько изображений JPG, PNG или WebP. Для замены загрузите новый файл и выберите его в нужном материале.',
  },
  access: {
    create: staff,
    update: staff,
    delete: admin,
    read: ({ req }) => (req.user ? true : { approved: { equals: true } }),
  },
  hooks: {
    beforeOperation: [protectUpload],
    beforeChange: [prepareImage],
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
    bulkUpload: true,
    crop: false,
    pasteURL: false,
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
      name: 'alt',
      type: 'text',
      label: 'Описание фотографии',
      required: true,
      validate: captionValidation,
      admin: {
        components: { Field: '/collections/MediaCaption#MediaCaption' },
        placeholder: 'Например, «Песни у костра на берегу озера»',
      },
    },
    {
      type: 'collapsible',
      label: 'Источник и вид изображения',
      admin: { initCollapsed: true, condition: (_, __, { user }) => user?.role === 'admin' },
      fields: [
        {
          name: 'source',
          type: 'text',
          label: 'Источник',
          required: true,
          defaultValue: () => source,
          access: { ...managed, read: administrator },
        },
        {
          name: 'kind',
          type: 'select',
          label: 'Вид изображения',
          defaultValue: 'photo',
          access: managed,
          admin: { isClearable: false },
          options: [
            { value: 'photo', label: 'Фотография' },
            { value: 'illustration', label: 'Иллюстрация' },
          ],
        },
      ],
    },
    {
      name: 'approved',
      type: 'checkbox',
      label: 'Разрешить публикацию на сайте',
      defaultValue: false,
      access: managed,
      admin: {
        condition: (_, __, { user }) => user?.role === 'admin',
        description:
          'После разрешения файл станет доступен по прямой ссылке. Вы можете снять разрешение в любой момент.',
      },
    },
    {
      name: 'approvalBasis',
      type: 'textarea',
      label: 'Основание для публикации фотографии',
      access: { ...managed, read: administrator },
      admin: {
        condition: (data, _, { user }) =>
          user?.role === 'admin' && data.approved && data.kind !== 'illustration',
        description:
          'Укажите, где хранится согласие на публикацию. Эту заметку видит только администратор.',
      },
    },
  ],
}
