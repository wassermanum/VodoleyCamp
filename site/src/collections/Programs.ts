import { importFields } from './import-fields'
import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { publicContent } from '../access/content'

export const Programs: CollectionConfig = {
  slug: 'programs',
  labels: { singular: 'Программа', plural: 'Программы' },
  admin: {
    preview: (doc) => (doc.id ? '/preview/programs/' + doc.id : null),
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status'],
  },
  versions: { drafts: true },
  access: publicContent(),
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const linked = await req.payload.count({
          collection: 'sessions',
          where: { program: { equals: id } },
          req,
        })
        const albums = await req.payload.count({
          collection: 'albums',
          where: { program: { equals: id } },
          req,
        })
        if (albums.totalDocs) throw new APIError('Программа используется в фотоархиве.', 409)
        if (linked.totalDocs) throw new APIError('Сначала перенесите заезды этой программы.', 409)
      },
    ],
  },
  fields: [
    ...importFields,
    { name: 'title', type: 'text', label: 'Название', required: true },
    {
      name: 'slug',
      type: 'text',
      label: 'Постоянный адрес',
      unique: true,
      required: true,
      validate: (value: string | null | undefined) =>
        Boolean(value && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) ||
        'Используйте строчные латинские буквы, цифры и дефисы.',
      access: { update: ({ doc }) => !doc?.slug },
    },
    { name: 'summary', type: 'textarea', label: 'Краткое описание', required: true },
    { name: 'legend', type: 'textarea', label: 'Легенда' },
    {
      name: 'activities',
      type: 'array',
      label: 'Занятия',
      fields: [
        { name: 'title', label: 'Название', type: 'text', required: true },
        { name: 'description', label: 'Описание', type: 'textarea' },
        { name: 'image', label: 'Иллюстрация', type: 'upload', relationTo: 'media' },
      ],
    },
    { name: 'cover', type: 'upload', label: 'Обложка', relationTo: 'media' },
    {
      name: 'themeKey',
      type: 'select',
      label: 'Оформление',
      defaultValue: 'default',
      required: true,
      options: [
        { label: 'Полевой дневник', value: 'default' },
        { label: 'Школа волшебства', value: 'wizard-school' },
        { label: 'Киноклуб', value: 'cinema' },
      ],
    },
  ],
}
