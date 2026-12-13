import { address, protectSlug, guardUpload, protectUpload, replacementGuide } from './guards'
import { importFields } from './import-fields'
import { imagesField } from './Archive'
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
  hooks: {
    beforeOperation: [protectUpload],
    beforeDelete: [guardUpload],
  },
  upload: {
    staticDir: path.resolve(process.env.LOCAL_STORAGE_ROOT || '.', 'uploads/documents'),
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  fields: [
    {
      type: 'text',
      name: 'title',
      label: 'Название',
      required: true,
      admin: { description: replacementGuide },
    },
    { type: 'checkbox', name: 'approved', label: 'Разрешено публиковать', defaultValue: false },
  ],
}
export const Pages: CollectionConfig = {
  slug: 'pages',
  hooks: { beforeChange: [protectSlug] },
  labels: { singular: 'Страница', plural: 'Страницы и памятки' },
  admin: { useAsTitle: 'title', preview: (doc) => (doc.id ? '/preview/pages/' + doc.id : null) },
  versions: { drafts: true },
  access: publicContent(),
  fields: [
    ...importFields,
    { name: 'title', type: 'text', label: 'Название', required: true },
    address,
    {
      name: 'section',
      label: 'Раздел',
      type: 'select',
      defaultValue: 'parents',
      required: true,
      index: true,
      options: [
        { label: 'Родителям', value: 'parents' },
        { label: 'О лагере', value: 'about' },
        { label: 'Условия и документы', value: 'info' },
      ],
    },
    { name: 'sortOrder', label: 'Порядок', type: 'number', defaultValue: 0 },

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
    imagesField(),
  ],
}
export const People: CollectionConfig = {
  slug: 'people',
  hooks: { beforeChange: [protectSlug] },
  admin: { useAsTitle: 'name' },
  access: publicContent(),
  versions: { drafts: true },
  labels: { singular: 'Участник команды', plural: 'Команда лагеря' },
  fields: [
    ...importFields,
    { name: 'name', type: 'text', required: true, label: 'Публичное имя' },
    {
      name: 'slug',
      label: 'Адрес профиля',
      type: 'text',
      unique: true,
      validate: (v?: string | null) =>
        !v || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) || 'Нужен адрес латиницей',
    },
    { name: 'listed', type: 'checkbox', label: 'В текущей команде', defaultValue: true },
    { name: 'sortOrder', type: 'number', label: 'Порядок', defaultValue: 0 },
    { name: 'bio', type: 'textarea', label: 'Представление' },
    { name: 'portrait', type: 'upload', relationTo: 'media', label: 'Портрет' },
    imagesField(),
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
    { name: 'address', label: 'Адрес центра', type: 'text' },
    {
      name: 'contacts',
      label: 'Дополнительные контакты',
      type: 'array',
      fields: [
        { type: 'text', name: 'label', required: true, label: 'Назначение' },
        { type: 'text', name: 'phone', label: 'Телефон' },
        { type: 'email', name: 'email', label: 'Почта' },
      ],
    },
    {
      name: 'navigation',
      label: 'Меню. Оставьте пустым для стандартной навигации',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true, label: 'Подпись' },
        {
          name: 'path',
          type: 'text',
          required: true,
          label: 'Путь на сайте',
          validate: (v?: string | null) =>
            Boolean(v && /^\/[a-z0-9/?&=#_-]*$/.test(v) && !v.startsWith('//')) ||
            'Укажите внутренний путь, например /sessions',
        },
        { name: 'footerOnly', type: 'checkbox', label: 'Только в подвале' },
      ],
    },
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
    {
      name: 'featured',
      type: 'relationship',
      relationTo: 'programs',
      hasMany: true,
      label: 'Избранные программы по порядку',
      admin: { hidden: true },
    },
    { name: 'intro', type: 'textarea', label: 'Вступление' },
    { name: 'cover', type: 'upload', relationTo: 'media', label: 'Главная фотография' },
    {
      name: 'highlights',
      label: 'О лагере',
      type: 'array',
      fields: [
        { name: 'title', type: 'text', label: 'Заголовок', required: true },
        { name: 'description', type: 'textarea', label: 'Описание', required: true },
      ],
    },
    { name: 'about', type: 'textarea', label: 'О выездных программах' },
    imagesField(),
  ],
}
