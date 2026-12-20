import { importFields } from './import-fields'
import { APIError, type CollectionConfig, type Where } from 'payload'
import { admin, staff } from '../access/content'
import { guestRead } from '../access/preview'
import { adminChanges, administrator, advancedSettings, technicalField } from './trip-rows'

export const Venues: CollectionConfig = {
  slug: 'venues',
  labels: { singular: 'Место проведения', plural: 'Места проведения' },
  admin: {
    group: 'Проекты',
    useAsTitle: 'title',
    listSearchableFields: ['title', 'locality'],
    defaultColumns: ['title', 'locality', 'listed'],
    description:
      'Одно место можно выбрать в нескольких сменах. Изменения во всех связанных сменах появятся сразу после сохранения.',
  },
  access: {
    create: staff,
    update: staff,
    delete: admin,
    read: ({ req }): true | Where =>
      req.user
        ? true
        : guestRead(req)
          ? { or: [{ listed: { equals: true } }, { importKey: { exists: true } }] }
          : { listed: { equals: true } },
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const linked = await req.payload.count({
          collection: 'sessions',
          where: { venue: { equals: id } },
          req,
        })
        if (linked.totalDocs)
          throw new APIError('Сначала выберите другое место в связанных сменах.', 409)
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
          label: 'Условия на базе',
          fields: [
            {
              name: 'description',
              type: 'textarea',
              label: 'Коротко о месте',
              admin: {
                rows: 3,
                description:
                  'Укажите, где находится база и чем она интересна. Для бытовых условий есть поля ниже.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'lodging',
                  type: 'textarea',
                  label: 'Проживание',
                  admin: {
                    rows: 4,
                    description: 'Сколько человек в комнате, где расположены удобства.',
                  },
                },
                {
                  name: 'meals',
                  type: 'textarea',
                  label: 'Питание',
                  admin: {
                    rows: 4,
                    description:
                      'Условия питания и проживания можно уточнить отдельно для каждой смены.',
                  },
                },
              ],
            },
            {
              name: 'grounds',
              type: 'textarea',
              label: 'Территория и инфраструктура',
              admin: { rows: 3 },
            },
          ],
        },
        {
          label: 'Фотографии',
          fields: [
            { name: 'cover', type: 'upload', relationTo: 'media', label: 'Главное фото базы' },
            {
              name: 'gallery',
              type: 'upload',
              relationTo: 'media',
              hasMany: true,
              label: 'Фотографии базы',
              admin: {
                description: 'Снимки в выбранном порядке появятся в галерее на страницах смен.',
              },
            },
          ],
        },
      ],
    },
    {
      name: 'listed',
      type: 'checkbox',
      label: 'Показывать информацию о базе на сайте',
      defaultValue: true,
      admin: {
        description: 'В каждой смене сохраняются название и населённый пункт на дату выбора места.',
      },
    },
    {
      type: 'collapsible',
      label: 'Служебные настройки',
      admin: advancedSettings,
      fields: [
        {
          name: 'website',
          type: 'text',
          label: 'Сайт места проведения',
          access: { ...adminChanges, read: administrator },
          admin: {
            ...technicalField,
            description: 'Для справки. Ссылка не показывается на странице смены.',
          },
          validate: (v?: string | null) =>
            !v || /^https?:\/\/[^\s]+$/i.test(v) || 'Введите адрес сайта.',
        },
      ],
    },
    ...importFields,
  ],
}
