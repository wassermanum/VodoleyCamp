import type { Session } from '../payload-types'
import { remainingPlaces } from './availability'
import {
  adminChanges,
  administrator,
  advancedSettings,
  technicalField,
  tripRows,
} from './trip-rows'
import { importFields } from './import-fields'
import type { CollectionConfig, NumberField, TextField } from 'payload'
import { APIError, ValidationError } from 'payload'
import { publicContent } from '../access/content'
import {
  enrollment,
  seasons,
  options,
  isCalendarDay,
  validBookingURL,
  projectPeriod,
} from '../lib/content/calendar'

const calendarDay = '/collections/CalendarDay#CalendarDay'
const day = (name: 'startDay' | 'endDay', label: string): TextField => ({
  name,
  label,
  type: 'text',
  index: true,
  admin: {
    components: {
      Field: calendarDay,
      ...(name === 'startDay' && { Cell: '/collections/CalendarDay#SessionPeriodCell' }),
    },
  },
  validate: (value, { siblingData }) => {
    if (!value) return true
    if (!isCalendarDay(value)) return 'Выберите существующую дату в календаре.'
    const { startDay } = siblingData as { startDay?: string }
    return name !== 'endDay' || !startDay || value! >= startDay || 'Окончание раньше начала.'
  },
})
const integer = (name: string, label: string, description?: string): NumberField => ({
  name,
  label,
  type: 'number',
  admin: { step: 1, description },
  min: 0,
  validate: (value, { siblingData }) => {
    if (value == null) return true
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
  labels: { singular: 'Смена', plural: 'Смены и выезды' },
  admin: {
    group: 'Проекты',
    description: 'Здесь собраны смены с точными датами и анонсы на будущий сезон.',
    preview: (doc) => (doc.id ? '/preview/sessions/' + doc.id : null),
    useAsTitle: 'adminTitle',
    listSearchableFields: ['program.title', 'edition', 'venueTitle', 'startDay'],
    defaultColumns: ['program', 'startDay', 'enrollment', 'remainingPlaces', 'price', '_status'],
  },
  // Relationship selectors request only the title. Include the fields needed
  // to distinguish a seasonal announcement from an already dated trip.
  forceSelect: {
    program: true,
    startDay: true,
    endDay: true,
    edition: true,
    season: true,
    plannedYear: true,
  },
  access: publicContent('program'),
  versions: { drafts: true },
  hooks: {
    afterRead: [
      ({ doc, req }) => {
        if (req.user && doc.adminTitle) {
          const label = doc.edition?.trim() || doc.adminTitle
          doc.adminTitle = label + ' · ' + projectPeriod(doc as Session)
        }
        return doc
      },
    ],
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const current = { ...originalDoc, ...data }
        if (current._status === 'published') {
          const errors: { path: string; message: string }[] = []
          const dated = Boolean(current.startDay || current.endDay)
          if (dated) {
            if (!isCalendarDay(current.startDay))
              errors.push({ path: 'startDay', message: 'Выберите дату начала смены.' })
            if (!isCalendarDay(current.endDay) || current.endDay < current.startDay)
              errors.push({ path: 'endDay', message: 'Проверьте дату окончания смены.' })
            if (!current.venue)
              errors.push({ path: 'venue', message: 'Выберите место проведения смены.' })
          } else {
            if (!current.plannedYear)
              errors.push({ path: 'plannedYear', message: 'Укажите год анонса или выберите даты.' })
            if (!['announced', 'cancelled'].includes(current.enrollment))
              errors.push({
                path: 'enrollment',
                message: 'Для смены без дат выберите «Анонсирован».',
              })
          }
          if (dated || current.minAge != null || current.maxAge != null) {
            if (current.minAge == null)
              errors.push({ path: 'minAge', message: 'Укажите минимальный возраст.' })
            if (current.maxAge == null || current.minAge > current.maxAge)
              errors.push({ path: 'maxAge', message: 'Проверьте максимальный возраст.' })
          }
          if (current.enrollment === 'open' && !validBookingURL(current.bookingURL))
            errors.push({
              path: 'bookingURL',
              message: 'Добавьте ссылку на запись или консультацию.',
            })
          if (errors.length) {
            // Keep field paths for the form, and a readable summary for API clients.
            const invalid = new ValidationError({ collection: 'sessions', errors, req })
            invalid.message = errors.map((error) => error.message).join(' ')
            throw invalid
          }
        }
        if (current.startDay && current.endDay) data.plannedYear = null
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
        } else if (!current.venue && originalDoc?.venue) {
          data.venueTitle = null
          data.venueLocality = null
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
      name: 'adminTitle',
      type: 'text',
      label: 'Смена',
      virtual: 'program.title',
      admin: { ...technicalField, hidden: true },
      access: { read: ({ req }) => Boolean(req.user) },
    },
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
          admin: { description: 'Сюжет, занятия и фото берутся из программы.' },
        },
        {
          name: 'venue',
          label: 'Место проведения',
          type: 'relationship',
          relationTo: 'venues',
          index: true,
          admin: { description: 'Можно выбрать позже, пока даты неизвестны.' },
        },
      ],
    },
    {
      name: 'edition',
      label: 'Название этой смены',
      type: 'text',
      admin: { placeholder: 'Оставьте пустым, чтобы взять название программы' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Даты и запись',
          admin: {
            description:
              'Для анонса выберите сезон, укажите год и оставьте статус «Анонсирован». Если даты уже известны, укажите их вместо года.',
          },
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'season',
                  label: 'Сезон',
                  type: 'select',
                  options: options(seasons),
                  required: true,
                },
                {
                  name: 'plannedYear',
                  label: 'Год анонса',
                  type: 'number',
                  min: 1000,
                  max: 9999,
                  index: true,
                  validate: (v: number | null | undefined) =>
                    v == null ||
                    (Number.isInteger(v) && v >= 1000 && v <= 9999) ||
                    'Введите год из четырёх цифр.',
                  admin: {
                    condition: (data) => !data.startDay && !data.endDay,
                    step: 1,
                  },
                },
              ],
            },
            {
              type: 'row',
              fields: [day('startDay', 'Даты смены'), day('endDay', 'Окончание смены')],
            },
            {
              type: 'row',
              fields: [
                integer('minAge', 'Возраст от, лет'),
                integer('maxAge', 'Возраст до, лет'),
                integer('price', 'Стоимость, ₽', 'Пусто — цена уточняется. Ноль — бесплатно.'),
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'enrollment',
                  label: 'Статус записи',
                  type: 'select',
                  options: options(enrollment),
                  defaultValue: 'announced',
                  required: true,
                },
                remainingPlaces,
              ],
            },
            {
              name: 'bookingURL',
              label: 'Ссылка для записи',
              type: 'text',
              admin: {
                condition: (data, _siblingData, { user }) =>
                  user?.role !== 'editor' || data.enrollment === 'open' || Boolean(data.bookingURL),
                placeholder: 'https://',
                description: 'При открытой записи сюда ведёт кнопка «Записаться».',
              },
              validate: (v: string | null | undefined) =>
                !v || validBookingURL(v) || 'Введите HTTPS-ссылку.',
            },
            {
              name: 'dayCamp',
              label: 'Дневная смена в городе',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                description:
                  'Отметьте для раздела «Городские проекты». Остальные смены появятся в «Выездных проектах».',
              },
            },
            {
              name: 'sessionTheme',
              type: 'select',
              label: 'Оформление страницы',
              defaultValue: 'neutral',
              options: options({
                neutral: 'Нейтральная (общая)',
                autumn: seasons.autumn,
                winter: seasons.winter,
                spring: seasons.spring,
                summer: seasons.summer,
              }),
              admin: {
                description: 'Меняет цвета и иллюстрации. Сезон для поиска выбирается отдельно.',
                isClearable: false,
              },
            },
          ],
        },
        {
          label: 'Команда',
          admin: {
            description:
              'Выберите людей из общей команды. Порядок в этом списке совпадает с порядком на странице.',
          },
          fields: [
            {
              name: 'team',
              type: 'array',
              label: 'Команда проекта',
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
                      label: 'Сотрудник',
                    },
                    {
                      name: 'role',
                      type: 'text',
                      required: true,
                      label: 'Роль на смене',
                      admin: { placeholder: 'Например, старший вожатый' },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Услуги и скидки',
          fields: [
            {
              name: 'includedItems',
              type: 'array',
              label: 'Что входит в стоимость',
              admin: { ...tripRows, description: 'Каждую услугу добавляйте отдельной строкой.' },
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
              label: 'Скидки и условия',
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
              label: 'Последний день действия скидок',
              admin: {
                condition: (data) => Boolean(data.loyaltyEnabled),
                description: 'Оставьте пустым, если срок не ограничен.',
                components: { Field: calendarDay },
              },
              validate: (v?: string | null) => !v || isCalendarDay(v) || 'Нужна календарная дата',
            },
          ],
        },
        {
          label: 'Поездка',
          fields: [
            {
              name: 'transfer',
              type: 'textarea',
              label: 'Трансфер',
              admin: { description: 'Укажите точку сбора и маршрут туда и обратно.' },
            },
            {
              name: 'meals',
              type: 'textarea',
              label: 'Питание на этой смене',
              admin: { description: 'Если оставить пустым, используем описание питания базы.' },
            },
            {
              name: 'accommodation',
              type: 'textarea',
              label: 'Проживание на этой смене',
              admin: {
                description: 'Если оставить пустым, используем описание проживания на базе.',
              },
            },
            {
              name: 'schedule',
              type: 'textarea',
              label: 'Распорядок дня',
              admin: { description: 'Каждое событие с новой строки. Например, «9:30 Завтрак».' },
            },
            { name: 'preparation', type: 'textarea', label: 'Что взять и как подготовиться' },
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
      label: 'Служебные настройки и архив',
      admin: advancedSettings,
      fields: [
        {
          name: 'guides',
          label: 'Прежние ссылки на памятки',
          type: 'relationship',
          relationTo: 'pages',
          hasMany: true,
          access: adminChanges,
          admin: {
            ...technicalField,
            description: 'На странице смены теперь общая ссылка «Условия и документы».',
          },
        },
        {
          name: 'included',
          type: 'textarea',
          access: adminChanges,
          label: 'Прежний текст об услугах и питании',
          admin: {
            ...technicalField,
            description: 'Используется, пока не заполнен список на вкладке «Услуги и скидки».',
          },
        },
        {
          name: 'sourceNotes',
          type: 'textarea',
          label: 'Архивный текст для сверки условий',
          access: { ...adminChanges, read: administrator },
          admin: {
            ...technicalField,
            description: 'Виден только администратору. Сверьте даты и цены перед публикацией.',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'venueTitle',
              type: 'text',
              label: 'Место проведения на дату выбора',
              admin: { ...technicalField, readOnly: true },
            },
            {
              name: 'venueLocality',
              type: 'text',
              label: 'Населённый пункт на дату выбора',
              admin: { ...technicalField, readOnly: true },
            },
          ],
        },
        {
          name: 'timeZone',
          label: 'Часовой пояс',
          type: 'text',
          defaultValue: 'Europe/Moscow',
          required: true,
          admin: {
            ...technicalField,
            description: 'По этому времени определяются начало и завершение смены.',
          },
          access: adminChanges,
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
