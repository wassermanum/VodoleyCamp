import path from 'node:path'
import type { CollectionConfig, Field, GlobalConfig } from 'payload'
import {
  lexicalEditor,
  HeadingFeature,
  ParagraphFeature,
  BoldFeature,
  ItalicFeature,
  UnorderedListFeature,
  OrderedListFeature,
  LinkFeature,
  FixedToolbarFeature,
} from '@payloadcms/richtext-lexical'
import { admin, publicContent, staff } from '../access/content'
import { validBookingURL } from '../lib/content/calendar'

export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: 'Документ', plural: 'Документы для родителей' },
  admin: { useAsTitle: 'title' },
  access: {
    create: admin,
    update: admin,
    delete: admin,
    read: ({ req }) => (req.user ? true : { approved: { equals: true } }),
  },
  upload: {
    staticDir: path.resolve(process.env.LOCAL_STORAGE_ROOT || '.', 'uploads/documents'),
    mimeTypes: ['application/pdf'],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  fields: [
    { type: 'text', name: 'title', label: 'Название', required: true },
    { type: 'checkbox', name: 'approved', label: 'Разрешено публиковать', defaultValue: false },
  ],
}
export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Памятка', plural: 'Памятки' },
  admin: { useAsTitle: 'title', preview: (doc) => (doc.id ? '/preview/pages/' + doc.id : null) },
  versions: { drafts: true },
  access: publicContent(),
  fields: [
    { name: 'title', type: 'text', label: 'Название', required: true },
    {
      name: 'slug',
      type: 'text',
      label: 'Постоянный адрес',
      unique: true,
      required: true,
      validate: (v: string | null | undefined) =>
        Boolean(v && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) ||
        'Используйте латинские буквы, цифры и дефисы.',
      access: { update: ({ doc }) => !doc?.slug },
    },
    {
      name: 'body',
      type: 'richText',
      label: 'Текст памятки',
      required: true,
      editor: lexicalEditor({
        features: [
          ParagraphFeature(),
          HeadingFeature({ enabledHeadingSizes: ['h2', 'h3'] }),
          BoldFeature(),
          ItalicFeature(),
          UnorderedListFeature(),
          OrderedListFeature(),
          LinkFeature({ enabledCollections: ['pages'] }),
          FixedToolbarFeature(),
        ],
      }),
    },
    {
      name: 'documents',
      type: 'relationship',
      relationTo: 'documents',
      hasMany: true,
      label: 'Документы',
    },
  ],
}
export const People: CollectionConfig = {
  slug: 'people',
  admin: { useAsTitle: 'name' },
  access: publicContent(),
  versions: { drafts: true },
  labels: { singular: 'Участник команды', plural: 'Команда лагеря' },
  fields: [
    { name: 'name', type: 'text', required: true, label: 'Публичное имя' },
    { name: 'bio', type: 'textarea', label: 'Представление' },
    { name: 'portrait', type: 'upload', relationTo: 'media', label: 'Портрет' },
  ],
}
const urlField: Field = {
  name: 'url',
  type: 'text',
  required: true,
  label: 'Ссылка',
  validate: (v: string | null | undefined) => validBookingURL(v) || 'Введите HTTPS-ссылку.',
}
export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Контакты сайта',
  access: { read: () => true, update: admin },
  fields: [
    { name: 'email', type: 'email', label: 'Электронная почта' },
    { name: 'phone', type: 'text', label: 'Телефон' },
    {
      name: 'links',
      type: 'array',
      label: 'Официальные ссылки',
      fields: [{ name: 'label', type: 'text', required: true, label: 'Название' }, urlField],
    },
  ],
}
export const Homepage: GlobalConfig = {
  slug: 'homepage',
  label: 'Главная страница',
  access: { read: () => true, update: staff },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Заголовок',
      defaultValue: 'Тематические смены лагеря «Водолей»',
    },
    { name: 'intro', type: 'textarea', label: 'Вступление' },
  ],
}
