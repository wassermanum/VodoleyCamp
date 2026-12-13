import { importFields } from './import-fields'
import { APIError, type CollectionConfig } from 'payload'
import { admin, staff } from '../access/content'

export const Venues: CollectionConfig = {
  slug: 'venues',
  labels: { singular: 'Место проведения', plural: 'Места проведения' },
  admin: {
    group: 'Смены',
    useAsTitle: 'title',
    defaultColumns: ['title', 'locality', 'listed'],
    description: 'Опишите место один раз, чтобы выбирать его в разных заездах.',
  },
  access: {
    create: staff,
    update: staff,
    delete: admin,
    read: ({ req }) => (req.user ? true : { listed: { equals: true } }),
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const linked = await req.payload.count({
          collection: 'sessions',
          where: { venue: { equals: id } },
          req,
        })
        if (linked.totalDocs) throw new APIError('Место проведения используется в заездах.', 409)
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'title', type: 'text', label: 'Название места', required: true },
        { name: 'locality', type: 'text', label: 'Населённый пункт', required: true },
      ],
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'О месте',
          fields: [
            { name: 'description', type: 'textarea', label: 'Общее описание' },
            { name: 'lodging', type: 'textarea', label: 'Проживание' },
            { name: 'meals', type: 'textarea', label: 'Питание' },
            { name: 'grounds', type: 'textarea', label: 'Территория и инфраструктура' },
            {
              name: 'website',
              type: 'text',
              label: 'Сайт места проведения',
              validate: (v?: string | null) =>
                !v || /^https?:\/\/[^\s]+$/i.test(v) || 'Введите адрес сайта.',
            },
          ],
        },
        {
          label: 'Фотографии',
          fields: [
            { name: 'cover', type: 'upload', relationTo: 'media', label: 'Обложка' },
            {
              name: 'gallery',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Галерея места проведения',
            },
          ],
        },
      ],
    },
    {
      name: 'listed',
      type: 'checkbox',
      label: 'Показывать в справочнике мест проведения',
      defaultValue: true,
      admin: {
        description: 'В истории заездов сохраняются название и населённый пункт на дату выбора.',
      },
    },
    ...importFields,
  ],
}
