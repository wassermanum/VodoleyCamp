import { importFields } from './import-fields'
import type { CollectionConfig, NumberField, TextField } from 'payload'
import { APIError } from 'payload'
import { publicContent } from '../access/content'
import {
  enrollment,
  seasons,
  options,
  isCalendarDay,
  validBookingURL,
} from '../lib/content/calendar'

const day = (name: 'startDay' | 'endDay', label: string): TextField => ({
  name,
  label,
  type: 'text',
  required: true,
  index: true,
  admin: { description: 'Календарная дата в формате ГГГГ-ММ-ДД.' },
  validate: (value, { siblingData }) => {
    if (!isCalendarDay(value)) return 'Введите существующую дату в формате ГГГГ-ММ-ДД.'
    const { startDay } = siblingData as { startDay?: string }
    return name !== 'endDay' || !startDay || value! >= startDay || 'Окончание раньше начала.'
  },
})
const integer = (name: string, label: string, required = true): NumberField => ({
  name,
  label,
  type: 'number',
  required,
  min: 0,
  validate: (value, { siblingData }) => {
    if (value == null) return !required || 'Укажите значение.'
    if (!Number.isSafeInteger(value) || value < 0) return 'Введите целое неотрицательное число.'
    return (
      name !== 'maxAge' ||
      value >= ((siblingData as { minAge?: number }).minAge ?? 0) ||
      'Проверьте границы возраста.'
    )
  },
})
export const Sessions: CollectionConfig = {
  slug: 'sessions',
  labels: { singular: 'Заезд', plural: 'Заезды' },
  admin: {
    preview: (doc) => (doc.id ? '/preview/sessions/' + doc.id : null),
    useAsTitle: 'startDay',
    defaultColumns: ['program', 'startDay', 'endDay', 'enrollment', '_status'],
  },
  access: publicContent('program'),
  versions: { drafts: true },
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        if (originalDoc?.id && data.program != null && data.program !== originalDoc.program) {
          const linked = await req.payload.count({
            collection: 'albums',
            where: { session: { equals: originalDoc.id } },
            req,
          })
          if (linked.totalDocs) throw new APIError('Сначала отвяжите альбомы этого заезда.', 409)
        }
        return data
      },
    ],
  },
  fields: [
    ...importFields,
    {
      name: 'team',
      type: 'array',
      label: 'Команда заезда',
      fields: [
        {
          name: 'person',
          type: 'relationship',
          relationTo: 'people',
          required: true,
          label: 'Сотрудник',
        },
        { name: 'role', type: 'text', required: true, label: 'Роль на заезде' },
      ],
    },
    {
      name: 'program',
      label: 'Программа',
      type: 'relationship',
      relationTo: 'programs',
      required: true,
      index: true,
    },
    {
      name: 'venue',
      label: 'База',
      type: 'relationship',
      relationTo: 'venues',
      required: true,
      index: true,
    },
    day('startDay', 'Начало'),
    day('endDay', 'Окончание'),
    {
      name: 'timeZone',
      label: 'Часовой пояс',
      type: 'text',
      defaultValue: 'Europe/Moscow',
      required: true,
      validate: (value: string | undefined | null) => {
        try {
          if (value) {
            new Intl.DateTimeFormat('ru', { timeZone: value })
            return true
          }
        } catch {
          return 'Неизвестный часовой пояс.'
        }
        return 'Введите часовой пояс IANA, например Europe/Moscow.'
      },
    },
    { name: 'season', label: 'Сезон', type: 'select', options: options(seasons), required: true },
    integer('minAge', 'Возраст от'),
    integer('maxAge', 'Возраст до'),
    integer('price', 'Стоимость в рублях', false),
    {
      name: 'enrollment',
      label: 'Набор',
      type: 'select',
      options: options(enrollment),
      defaultValue: 'announced',
      required: true,
    },
    {
      name: 'bookingURL',
      label: 'Ссылка для записи',
      type: 'text',
      validate: (v: string | null | undefined) =>
        !v || validBookingURL(v) || 'Введите HTTPS-ссылку.',
    },
    { name: 'transfer', type: 'textarea', label: 'Условия трансфера' },
    { name: 'accommodation', type: 'textarea', label: 'Условия размещения на этом заезде' },
  ],
}
