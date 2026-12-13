import { address, protectSlug } from './guards'
import { importFields } from './import-fields'
import { imagesField } from './Archive'
import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { publicContent } from '../access/content'

export const Programs: CollectionConfig = {
  slug: 'programs',
  labels: { singular: 'Программа', plural: 'Программы' },
  admin: {
    preview: (doc) => (doc.id ? '/preview/programs/' + doc.id : null),
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'archived', '_status'],
  },
  versions: { drafts: true },
  access: publicContent(),
  hooks: {
    beforeChange: [protectSlug],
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
    address,
    {
      name: 'archived',
      type: 'checkbox',
      label: 'Только в архиве',
      defaultValue: false,
      admin: {
        description:
          'Убирает программу из текущего каталога и ближайших заездов. Архив по годам и прямые ссылки сохраняются.',
      },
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
    imagesField(),
    { name: 'eyebrow', type: 'text', label: 'Подзаголовок' },
    { name: 'legendTitle', type: 'text', label: 'Заголовок истории' },
    {
      name: 'themeKey',
      type: 'text',
      required: true,
      defaultValue: 'default',
      label: 'Оформление',
      admin: { components: { Field: '/themes/ThemeField#ThemeField' } },
    },
  ],
}
