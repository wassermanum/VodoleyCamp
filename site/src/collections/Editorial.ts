import { assignAddress, automaticAddress } from './addresses'
import { protectSlug, guardUpload, protectUpload, replacementGuide } from './guards'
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
import { previewFileLinks, readUpload } from '../access/preview'
import { validBookingURL } from '../lib/content/calendar'

export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: 'Документ', plural: 'Документы' },
  admin: {
    useAsTitle: 'title',
    group: 'Файлы и альбомы',
    defaultColumns: ['title', 'approved', 'updatedAt'],
    hidden: ({ user }) => user?.role !== 'admin',
    description:
      'Принимаются PDF и DOCX. После разрешения документ появится в разделе «Условия и документы».',
  },
  access: {
    create: admin,
    update: admin,
    delete: admin,
    read: readUpload('documents'),
  },
  hooks: {
    afterRead: [previewFileLinks],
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
      label: 'Название для посетителей',
      required: true,
      admin: { description: replacementGuide },
    },
    {
      type: 'checkbox',
      name: 'approved',
      label: 'Показывать на сайте в разделе «Условия и документы»',
      defaultValue: false,
    },
  ],
}
const order: Field = {
  name: 'sortOrder',
  label: 'Порядок в списке',
  type: 'number',
  defaultValue: 0,
  admin: {
    position: 'sidebar',
    condition: (_data, _siblingData, { user }) => user?.role === 'admin',
    description: 'Меньшие числа показываются первыми.',
  },
}

export const Pages: CollectionConfig = {
  slug: 'pages',
  hooks: { beforeValidate: [assignAddress], beforeChange: [protectSlug] },
  labels: { singular: 'Страница', plural: 'Страницы и памятки' },
  admin: {
    group: 'Страницы и новости',
    defaultColumns: ['title', 'section', '_status'],
    useAsTitle: 'title',
    preview: (doc) => (doc.id ? '/preview/pages/' + doc.id : null),
  },
  versions: { drafts: true },
  access: publicContent(),
  fields: [
    ...importFields,
    { name: 'title', type: 'text', label: 'Название страницы', required: true },
    {
      name: 'section',
      label: 'Где показать страницу',
      admin: { description: 'От раздела зависит ссылка на страницу. Выберите его до публикации.' },
      type: 'select',
      defaultValue: 'parents',
      required: true,
      index: true,
      options: [
        { label: 'Условия и документы · подготовка к поездке', value: 'parents' },
        { label: 'О нас', value: 'about' },
        { label: 'Условия и документы · правила и договоры', value: 'info' },
      ],
    },
    {
      name: 'body',
      type: 'richText',
      label: 'Текст страницы',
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
      label: 'Документы для скачивания',
      admin: { description: 'Выберите готовые файлы. Новые документы загружает администратор.' },
    },
    imagesField(),
    order,
    automaticAddress,
  ],
}
export const People: CollectionConfig = {
  slug: 'people',
  hooks: { beforeValidate: [assignAddress], beforeChange: [protectSlug] },
  admin: {
    group: 'Страницы и новости',
    useAsTitle: 'name',
    defaultColumns: ['name', 'listed', '_status'],
  },
  access: publicContent(),
  versions: { drafts: true },
  labels: { singular: 'Участник команды', plural: 'Наша команда' },
  fields: [
    ...importFields,
    { name: 'name', type: 'text', required: true, label: 'Имя и фамилия на сайте' },
    { name: 'portrait', type: 'upload', relationTo: 'media', label: 'Фотография для карточки' },
    { name: 'bio', type: 'textarea', label: 'Об участнике команды', admin: { rows: 6 } },
    {
      name: 'listed',
      type: 'checkbox',
      label: 'Показывать в разделе «Наша команда»',
      defaultValue: true,
      admin: {
        description:
          'Если убрать отметку, опубликованная страница останется доступна по прямой ссылке.',
      },
    },
    imagesField(),
    order,
    { ...automaticAddress, required: false },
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
  label: 'Контакты и меню',
  admin: { group: 'Управление', hidden: ({ user }) => user?.role !== 'admin' },
  access: { read: () => true, update: admin },
  fields: [
    { name: 'phone', type: 'text', label: 'Основной телефон' },
    { name: 'email', type: 'email', label: 'Электронная почта' },
    { name: 'address', label: 'Адрес центра', type: 'text' },
    {
      name: 'contacts',
      label: 'Дополнительные контакты',
      labels: { singular: 'Контакт', plural: 'Контакты' },
      type: 'array',
      fields: [
        { type: 'text', name: 'label', required: true, label: 'Назначение' },
        { type: 'text', name: 'phone', label: 'Телефон' },
        { type: 'email', name: 'email', label: 'Почта' },
      ],
    },
    {
      name: 'navigation',
      label: 'Пункты меню',
      labels: { singular: 'Пункт меню', plural: 'Пункты меню' },
      admin: {
        description:
          'Если список пуст, используется стандартное меню. Свой список полностью заменяет его сверху и внизу страницы.',
      },
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true, label: 'Название пункта' },
        {
          name: 'path',
          type: 'text',
          required: true,
          label: 'Адрес внутри сайта',
          admin: { placeholder: '/sessions' },
          validate: (v?: string | null) =>
            Boolean(v && /^\/[a-z0-9/?&=#_-]*$/.test(v) && !v.startsWith('//')) ||
            'Укажите внутренний путь, например /sessions',
        },
        { name: 'footerOnly', type: 'checkbox', label: 'Только внизу страницы' },
      ],
    },
    {
      name: 'links',
      type: 'array',
      label: 'Официальные ссылки',
      labels: { singular: 'Ссылка', plural: 'Ссылки' },
      fields: [{ name: 'label', type: 'text', required: true, label: 'Название' }, urlField],
    },
  ],
}
export const Homepage: GlobalConfig = {
  slug: 'homepage',
  label: 'Главная и «О нас»',
  admin: {
    group: 'Страницы и новости',
    description:
      'Сохранённые изменения сразу появятся на сайте. Проекты, новости и отзывы подбираются автоматически.',
  },
  access: { read: () => true, update: staff },
  fields: [
    {
      name: 'featured',
      type: 'relationship',
      relationTo: 'programs',
      hasMany: true,
      label: 'Избранные программы по порядку',
      admin: { hidden: true },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Главная страница',
          fields: [
            {
              name: 'title',
              type: 'text',
              label: 'Главный заголовок',
              defaultValue: 'Тематические смены лагеря «Водолей»',
            },
            { name: 'intro', type: 'textarea', label: 'Текст под заголовком' },
            { name: 'cover', type: 'upload', relationTo: 'media', label: 'Первая фотография' },
            {
              name: 'images',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Остальные снимки для перелистывания',
              admin: {
                description:
                  'На главной показываются первые шесть разных снимков вместе с первой фотографией.',
              },
            },
          ],
        },
        {
          label: 'О нас',
          fields: [
            {
              name: 'highlights',
              label: 'Коротко о лагере',
              type: 'array',
              labels: { singular: 'Пункт', plural: 'Пункты' },
              fields: [
                { name: 'title', type: 'text', label: 'Заголовок', required: true },
                { name: 'description', type: 'textarea', label: 'Описание', required: true },
              ],
            },
            {
              name: 'about',
              type: 'textarea',
              label: 'Как проходят выездные проекты',
              admin: { rows: 7 },
            },
          ],
        },
      ],
    },
  ],
}
