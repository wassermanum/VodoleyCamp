import { tripRows } from './trip-rows'
import { randomUUID } from 'node:crypto'
import { address, protectSlug } from './guards'
import { importFields } from './import-fields'
import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { publicContent } from '../access/content'

export const Programs: CollectionConfig = {
  slug: 'programs',
  labels: { singular: 'Программа', plural: 'Программы' },
  admin: {
    group: 'Смены',
    description: 'Сюжет и занятия для разных заездов. Место, даты и стоимость выбираются в заезде.',
    preview: (doc) => (doc.id ? '/preview/programs/' + doc.id : null),
    useAsTitle: 'title',
    defaultColumns: ['title', 'archived', '_status'],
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
    { name: 'title', type: 'text', label: 'Название программы', required: true },
    { name: 'summary', type: 'textarea', label: 'Краткое описание', required: true },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'О программе',
          fields: [
            { name: 'eyebrow', type: 'text', label: 'Подзаголовок' },
            { name: 'legendTitle', type: 'text', label: 'Заголовок истории' },
            { name: 'legend', type: 'textarea', label: 'История и сюжет' },
            { name: 'notes', type: 'textarea', label: 'Дополнительные условия программы' },
          ],
        },
        {
          label: 'Занятия',
          fields: [
            {
              name: 'activities',
              type: 'array',
              label: 'Чем займутся дети',
              admin: tripRows,
              labels: { singular: 'Занятие', plural: 'Занятия' },
              fields: [
                { name: 'title', label: 'Название', type: 'text', required: true },
                { name: 'description', label: 'Описание', type: 'textarea' },
                { name: 'image', label: 'Иллюстрация', type: 'upload', relationTo: 'media' },
              ],
            },
          ],
        },
        {
          label: 'Фотографии',
          fields: [
            { name: 'cover', type: 'upload', label: 'Обложка', relationTo: 'media' },
            {
              name: 'images',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Фотографии в тексте',
            },
            {
              name: 'gallery',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Горизонтальная галерея программы',
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Архив и прежнее оформление',
      admin: { initCollapsed: true },
      fields: [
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
        {
          name: 'themeKey',
          type: 'text',
          required: true,
          defaultValue: 'default',
          label: 'Оформление',
          admin: { components: { Field: '/themes/ThemeField#ThemeField' } },
        },
      ],
    },
    // Keep imported addresses intact. New templates need an internal key, even for identical titles.
    {
      ...address,
      admin: { hidden: true },
      defaultValue: () => 'program-' + randomUUID(),
      disableDuplicate: true,
    },
    ...importFields,
  ],
}
