import type { CollectionConfig, Field, Where } from 'payload'
import { remainingPlaces } from './availability'
import { publicContent } from '../access/content'
import { guestRead } from '../access/preview'
import { validBookingURL } from '../lib/content/calendar'
import { protectSlug } from './guards'
import { assignAddress, automaticAddress } from './addresses'
import { importFields } from './import-fields'
import { imagesField } from './Archive'

const title: Field = { name: 'title', type: 'text', required: true, label: 'Заголовок' }
const body: Field = {
  name: 'body',
  type: 'textarea',
  required: true,
  label: 'Текст',
  admin: { rows: 7 },
}
const order: Field = {
  name: 'sortOrder',
  label: 'Порядок в списке',
  type: 'number',
  defaultValue: 0,
  admin: {
    position: 'sidebar',
    condition: (_data, _siblingData, { user }) => user?.role === 'admin',
    description: 'Меньшие числа показываются первыми.',
  },
}
const program: Field = {
  name: 'program',
  label: 'К какой программе относится',
  type: 'relationship',
  relationTo: 'programs',
}
const url: Field = {
  name: 'url',
  label: 'Ссылка для кнопки «Подробнее»',
  type: 'text',
  admin: { placeholder: 'https://' },
  validate: (v?: string | null) =>
    !v || validBookingURL(v) || 'Вставьте полную ссылку, начинающуюся с https://',
}
const shared = {
  access: publicContent(),
  versions: { drafts: true },
}
const editorial = { useAsTitle: 'title', group: 'Страницы и новости' }
export const News: CollectionConfig = {
  ...shared,
  slug: 'news',
  labels: { singular: 'Новость', plural: 'Новости' },
  admin: {
    ...editorial,
    description: 'Три первые новости по дате появятся на главной странице.',
    defaultColumns: ['title', 'publishedAt', '_status'],
  },
  hooks: { beforeValidate: [assignAddress], beforeChange: [protectSlug] },
  fields: [
    ...importFields,
    title,
    { ...body, label: 'Текст новости' },
    imagesField(),
    {
      type: 'collapsible',
      label: 'Рубрика, программа и вложения',
      admin: { initCollapsed: true },
      fields: [
        { name: 'category', type: 'text', label: 'Рубрика' },
        program,
        {
          name: 'documents',
          type: 'relationship',
          relationTo: 'documents',
          hasMany: true,
          label: 'Документы для скачивания',
        },
        url,
      ],
    },
    {
      name: 'publishedAt',
      type: 'date',
      label: 'Дата новости',
      required: true,
      index: true,
      defaultValue: () => new Date().toISOString(),
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
        description:
          'Влияет на порядок новостей. Чтобы показать новость на сайте, нажмите «Опубликовать».',
      },
    },
    automaticAddress,
  ],
}
export const Courses: CollectionConfig = {
  ...shared,
  slug: 'courses',
  labels: { singular: 'Городской проект', plural: 'Городские проекты' },
  admin: {
    ...editorial,
    group: 'Проекты',
    description:
      'Городские лагеря, школы и студии. Проект можно анонсировать до уточнения расписания и цены.',
    defaultColumns: ['title', 'period', 'remainingPlaces', '_status'],
  },
  hooks: { beforeValidate: [assignAddress], beforeChange: [protectSlug] },
  fields: [
    ...importFields,
    { ...title, label: 'Название проекта' },
    { ...body, label: 'Чем займутся участники' },
    {
      name: 'period',
      type: 'text',
      label: 'Когда проходит',
      admin: { placeholder: 'С сентября по май' },
    },
    {
      name: 'groups',
      label: 'Расписание по группам',
      admin: { description: 'Для каждой группы укажите возраст участников, время и адрес.' },
      type: 'array',
      labels: { singular: 'Группа', plural: 'Группы' },
      fields: [
        {
          name: 'ages',
          type: 'text',
          label: 'Возраст',
          required: true,
          admin: { placeholder: '13–17 лет' },
        },
        {
          name: 'schedule',
          type: 'text',
          label: 'Дни недели и время',
          required: true,
          admin: { placeholder: 'По субботам с 15:00 до 17:00' },
        },
        { name: 'location', type: 'text', label: 'Адрес занятий', required: true },
      ],
    },
    {
      name: 'fee',
      label: 'Стоимость',
      type: 'text',
      admin: { description: 'Укажите цену в рублях и за какой период она действует.' },
    },
    remainingPlaces,
    { ...url, label: 'Ссылка для записи' },
    imagesField(),
    order,
    automaticAddress,
  ],
}
export const Reviews: CollectionConfig = {
  ...shared,
  slug: 'reviews',
  labels: { singular: 'Отзыв', plural: 'Отзывы' },
  admin: {
    ...editorial,
    description:
      'Для показа на сайте нужны публикация и разрешение администратора. После правок редактора разрешение нужно получить заново.',
    defaultColumns: ['title', 'signature', 'year', 'approved', '_status'],
  },
  access: {
    ...publicContent(),
    read: ({ req }): true | Where =>
      req.user
        ? true
        : guestRead(req)
          ? { or: [{ approved: { equals: true } }, { importKey: { exists: true } }] }
          : { and: [{ approved: { equals: true } }, { _status: { equals: 'published' } }] },
  },
  fields: [
    ...importFields,
    {
      ...title,
      label: 'Заголовок отзыва',
      admin: { description: 'Можно взять короткую фразу автора.' },
    },
    { ...body, label: 'Текст отзыва' },
    { name: 'signature', label: 'Как подписать автора на сайте', type: 'text' },
    { name: 'year', label: 'Год отзыва', type: 'number', min: 1900, max: 9999 },
    program,
    imagesField(),
    order,
    {
      name: 'approved',
      label: 'Разрешить показ отзыва',
      admin: {
        position: 'sidebar',
        condition: (_data, _siblingData, { user }) => user?.role === 'admin',
      },
      type: 'checkbox',
      defaultValue: false,
      access: {
        create: ({ req }) => req.user?.role === 'admin',
        update: ({ req }) => req.user?.role === 'admin',
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ operation, req, data }) => {
        if (operation === 'update' && req.user?.role !== 'admin') data.approved = false
        return data
      },
    ],
  },
}
export const Videos: CollectionConfig = {
  ...shared,
  slug: 'videos',
  labels: { singular: 'Видеозапись', plural: 'Видео' },
  admin: {
    useAsTitle: 'title',
    group: 'Файлы и альбомы',
    description: 'Для публикации достаточно названия и ссылки на видео.',
    defaultColumns: ['title', 'program', '_status'],
  },
  fields: [
    ...importFields,
    { ...title, label: 'Название видео' },
    {
      ...url,
      label: 'Ссылка на видео',
      required: true,
      validate: (v?: string | null) =>
        validBookingURL(v) || 'Вставьте ссылку на видео, начинающуюся с https://',
    },
    program,
    {
      name: 'clip',
      type: 'upload',
      relationTo: 'clips',
      label: 'Видео для просмотра на сайте',
      admin: { description: 'При желании выберите готовый файл из библиотеки.' },
    },
    order,
  ],
}
