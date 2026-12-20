import { adminChanges, advancedSettings, technicalField, tripRows } from './trip-rows'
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
    group: 'Проекты',
    description:
      'Программа задаёт сюжет, занятия и фото для всех связанных смен. Даты, стоимость и место указывайте в «Сменах и выездах».',
    preview: (doc) => (doc.id ? '/preview/programs/' + doc.id : null),
    useAsTitle: 'title',
    defaultColumns: ['title', '_status', 'updatedAt'],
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
    {
      name: 'summary',
      type: 'textarea',
      label: 'Краткое описание',
      required: true,
      admin: {
        rows: 3,
        description: 'В двух-трёх предложениях расскажите, чем интересна эта программа.',
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'О программе',
          fields: [
            {
              name: 'legend',
              type: 'textarea',
              label: 'История и сюжет',
              admin: {
                rows: 7,
                description:
                  'Разделяйте абзацы пустой строкой. Для списка занятий есть отдельная вкладка.',
              },
            },
            {
              name: 'notes',
              type: 'textarea',
              label: 'Что ещё важно знать о программе',
              admin: { rows: 3 },
            },
            {
              type: 'collapsible',
              label: 'Заголовок и подпись над историей',
              admin: { initCollapsed: true },
              fields: [
                { name: 'eyebrow', type: 'text', label: 'Короткая подпись над заголовком' },
                {
                  name: 'legendTitle',
                  type: 'text',
                  label: 'Заголовок истории',
                  admin: { placeholder: 'О программе' },
                },
              ],
            },
          ],
        },
        {
          label: 'Занятия',
          fields: [
            {
              name: 'activities',
              type: 'array',
              label: 'Чем займёмся',
              admin: tripRows,
              labels: { singular: 'Занятие', plural: 'Занятия' },
              fields: [
                { name: 'title', label: 'Название', type: 'text', required: true },
                { name: 'description', label: 'Описание', type: 'textarea', admin: { rows: 3 } },
                { name: 'image', label: 'Фото занятия', type: 'upload', relationTo: 'media' },
              ],
            },
          ],
        },
        {
          label: 'Фотографии',
          fields: [
            {
              name: 'cover',
              type: 'upload',
              label: 'Фото на обложке',
              relationTo: 'media',
              admin: { description: 'На карточке проекта и рядом с возрастом и стоимостью.' },
            },
            {
              name: 'images',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Фотографии в тексте',
              admin: { description: 'Распределяются между абзацами истории в выбранном порядке.' },
            },
            {
              name: 'gallery',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Фото программы',
              admin: {
                description:
                  'Галерея с перелистыванием. Если добавить от одного до пяти снимков, сайт дополнит её другими фото этой программы.',
              },
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Архив и служебные настройки',
      admin: advancedSettings,
      fields: [
        {
          name: 'archived',
          type: 'checkbox',
          access: adminChanges,
          label: 'Только в архиве',
          defaultValue: false,
          admin: {
            description:
              'Скрывает связанные смены в каталоге и на главной странице. Прямые ссылки остаются доступны.',
          },
        },
        {
          name: 'themeKey',
          type: 'text',
          required: true,
          defaultValue: 'default',
          label: 'Запасная иллюстрация',
          access: adminChanges,
          admin: { ...technicalField, components: { Field: '/themes/ThemeField#ThemeField' } },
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
