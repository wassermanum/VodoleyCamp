import { importFields } from './import-fields'
import { APIError, type CollectionConfig } from 'payload'
import { admin, staff } from '../access/content'

export const Venues: CollectionConfig = {
  slug: 'venues',
  labels: { singular: 'База', plural: 'Базы' },
  admin: { useAsTitle: 'title' },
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
        if (linked.totalDocs) throw new APIError('База используется в заездах.', 409)
      },
    ],
  },
  fields: [
    ...importFields,
    {
      name: 'listed',
      type: 'checkbox',
      label: 'Показывать в справочнике баз',
      defaultValue: true,
      admin: { description: 'Снятие отметки не меняет историческое место опубликованных заездов.' },
    },
    { name: 'title', type: 'text', label: 'Название', required: true },
    { name: 'locality', type: 'text', label: 'Населённый пункт', required: true },
    { name: 'cover', type: 'upload', relationTo: 'media', label: 'Фотография' },
    { name: 'description', type: 'textarea', label: 'Описание базы' },
    {
      name: 'website',
      type: 'text',
      label: 'Сайт площадки',
      validate: (v?: string | null) =>
        !v || /^https?:\/\/[^\s]+$/i.test(v) || 'Введите адрес сайта.',
    },
  ],
}
