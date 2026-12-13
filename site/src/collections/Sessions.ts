import { tripRows } from './trip-rows'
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
    group: 'Смены',
    description: 'Выберите программу и место, укажите даты, состав команды и условия заезда.',
    preview: (doc) => (doc.id ? '/preview/sessions/' + doc.id : null),
    useAsTitle: 'startDay',
    defaultColumns: ['program', 'startDay', 'endDay', 'enrollment', 'sessionTheme', '_status'],
  },
  access: publicContent('program'),
  versions: { drafts: true },
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const current = { ...originalDoc, ...data }
        if (
          current._status === 'published' &&
          current.enrollment === 'open' &&
          !validBookingURL(current.bookingURL)
        )
          throw new APIError(
            'Для открытого набора добавьте ссылку на запись или консультацию.',
            400,
          )
        const id = (v: number | { id: number }) => (typeof v === 'object' && v ? v.id : v)
        if (
          current.venue &&
          (!originalDoc?.venueTitle || id(current.venue) !== id(originalDoc?.venue))
        ) {
          const venue = await req.payload.findByID({
            collection: 'venues',
            id: id(current.venue),
            depth: 0,
            req,
          })
          data.venueTitle = venue.title
          data.venueLocality = venue.locality
        } else if (originalDoc?.venueTitle) {
          data.venueTitle = originalDoc.venueTitle
          data.venueLocality = originalDoc.venueLocality
        }
        if (
          originalDoc?.id &&
          data.program != null &&
          id(data.program) !== id(originalDoc.program)
        ) {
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
    {
      type: 'row',
      fields: [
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
          label: 'Место проведения',
          type: 'relationship',
          relationTo: 'venues',
          required: true,
          index: true,
        },
      ],
    },
    {
      name: 'edition',
      label: 'Отдельное название заезда',
      type: 'text',
      admin: { description: 'Если оставить пустым, на странице будет название программы.' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Даты и набор',
          fields: [
            {
              type: 'row',
              fields: [day('startDay', 'Начало'), day('endDay', 'Окончание')],
            },
            {
              type: 'row',
              fields: [
                integer('minAge', 'Возраст от, лет'),
                integer('maxAge', 'Возраст до, лет'),
                {
                  name: 'season',
                  label: 'Сезон',
                  type: 'select',
                  options: options(seasons),
                  required: true,
                },
              ],
            },
            {
              type: 'row',
              fields: [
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
                  admin: { description: 'Обязательна при открытом наборе.' },
                  validate: (v: string | null | undefined) =>
                    !v || validBookingURL(v) || 'Введите HTTPS-ссылку.',
                },
              ],
            },
            {
              name: 'dayCamp',
              label: 'Дневная городская смена',
              type: 'checkbox',
              defaultValue: false,
            },
            {
              name: 'sessionTheme',
              type: 'select',
              label: 'Тема страницы заезда',
              defaultValue: 'neutral',
              options: options({
                neutral: 'Нейтральная (общая)',
                autumn: seasons.autumn,
                winter: seasons.winter,
                spring: seasons.spring,
                summer: seasons.summer,
              }),
              admin: {
                description:
                  'Меняет цвета и иллюстрации только на странице этого заезда. Сезон в календаре и фильтрах останется прежним.',
                isClearable: false,
              },
            },
          ],
        },
        {
          label: 'Вожатые',
          fields: [
            {
              name: 'team',
              type: 'array',
              label: 'Вожатые и команда заезда',
              labels: { singular: 'Участник команды', plural: 'Участники команды' },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'person',
                      type: 'relationship',
                      relationTo: 'people',
                      required: true,
                      label: 'Из команды лагеря',
                    },
                    { name: 'role', type: 'text', required: true, label: 'Роль в заезде' },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Стоимость и скидки',
          fields: [
            integer('price', 'Стоимость в рублях', false),
            {
              name: 'includedItems',
              type: 'array',
              label: 'Что входит в стоимость',
              admin: tripRows,
              labels: { singular: 'Услуга', plural: 'Услуги' },
              fields: [{ name: 'text', type: 'text', label: 'Услуга', required: true }],
            },
            {
              name: 'loyaltyEnabled',
              type: 'checkbox',
              defaultValue: false,
              label: 'Показывать программу лояльности',
            },
            {
              name: 'loyaltyOffers',
              type: 'array',
              label: 'Предложения программы лояльности',
              labels: { singular: 'Предложение', plural: 'Предложения' },
              admin: { ...tripRows, condition: (data) => Boolean(data.loyaltyEnabled) },
              fields: [
                { name: 'text', type: 'textarea', label: 'Предложение и условия', required: true },
              ],
            },
            {
              name: 'discounts',
              type: 'textarea',
              label: 'Дополнительные условия скидок',
              admin: { condition: (data) => Boolean(data.loyaltyEnabled) },
            },
            {
              name: 'discountUntil',
              type: 'text',
              label: 'Скидки действуют до, включительно',
              admin: {
                condition: (data) => Boolean(data.loyaltyEnabled),
                description: 'Дата в формате ГГГГ-ММ-ДД. Оставьте пустым, если срока нет.',
              },
              validate: (v?: string | null) => !v || isCalendarDay(v) || 'Нужна календарная дата',
            },
          ],
        },
        {
          label: 'Родителям',
          fields: [
            { name: 'transfer', type: 'textarea', label: 'Трансфер' },
            {
              name: 'accommodation',
              type: 'textarea',
              label: 'Особенности размещения на этом заезде',
            },
            {
              name: 'schedule',
              type: 'textarea',
              label: 'Распорядок дня',
              admin: { description: 'Каждое событие с новой строки. Например, «9:30 Завтрак».' },
            },
            { name: 'preparation', type: 'textarea', label: 'Что взять и как подготовиться' },
            {
              name: 'guides',
              label: 'Памятки и условия',
              type: 'relationship',
              relationTo: 'pages',
              hasMany: true,
            },
            {
              name: 'questions',
              label: 'Частые вопросы',
              admin: tripRows,
              type: 'array',
              labels: { singular: 'Вопрос', plural: 'Вопросы' },
              fields: [
                { name: 'question', type: 'text', required: true, label: 'Вопрос' },
                { name: 'answer', type: 'textarea', required: true, label: 'Ответ' },
              ],
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Архив и служебные данные',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'included',
          type: 'textarea',
          label: 'Прежний текст об услугах и питании',
          admin: {
            description: 'Перенесите актуальные услуги по одной во вкладку «Стоимость и скидки».',
          },
        },
        {
          name: 'sourceNotes',
          type: 'textarea',
          label: 'Архивный текст для сверки условий',
          access: { read: ({ req }) => Boolean(req.user) },
          admin: {
            description: 'Виден только сотрудникам. Сверьте даты и цены перед публикацией.',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'venueTitle',
              type: 'text',
              label: 'Место проведения на дату выбора',
              admin: { readOnly: true },
            },
            {
              name: 'venueLocality',
              type: 'text',
              label: 'Населённый пункт на дату выбора',
              admin: { readOnly: true },
            },
          ],
        },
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
      ],
    },
    ...importFields,
  ],
}
