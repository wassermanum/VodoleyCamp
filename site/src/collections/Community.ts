import type { CollectionConfig, Field, Where } from 'payload'
import { remainingPlaces } from './availability'
import { publicContent } from '../access/content'
import { validBookingURL } from '../lib/content/calendar'
import { address, protectSlug } from './guards'
import { importFields } from './import-fields'
import { imagesField } from './Archive'

const title: Field = { name: 'title', type: 'text', required: true, label: 'Заголовок' }
const body: Field = { name: 'body', type: 'textarea', required: true, label: 'Текст' }
const order: Field = { name: 'sortOrder', label: 'Порядок', type: 'number', defaultValue: 0 }
const program: Field = {
  name: 'program',
  label: 'Связанная программа',
  type: 'relationship',
  relationTo: 'programs',
}
const url: Field = {
  name: 'url',
  label: 'Ссылка',
  type: 'text',
  validate: (v?: string | null) => !v || validBookingURL(v) || 'Нужен адрес HTTPS',
}
const shared = {
  access: publicContent(),
  versions: { drafts: true },
  admin: { useAsTitle: 'title' },
}
export const News: CollectionConfig = {
  ...shared,
  slug: 'news',
  labels: { singular: 'Новость', plural: 'Новости' },
  hooks: { beforeChange: [protectSlug] },
  fields: [
    ...importFields,
    title,
    address,
    { name: 'publishedAt', type: 'date', label: 'Дата публикации', required: true, index: true },
    { name: 'category', type: 'text', label: 'Рубрика' },
    body,
    imagesField(),
    {
      name: 'documents',
      type: 'relationship',
      relationTo: 'documents',
      hasMany: true,
      label: 'Документы',
    },
    program,
    url,
  ],
}
export const Courses: CollectionConfig = {
  ...shared,
  slug: 'courses',
  labels: { singular: 'Городской проект', plural: 'Городские проекты' },
  hooks: { beforeChange: [protectSlug] },
  fields: [
    ...importFields,
    title,
    address,
    order,
    body,
    imagesField(),
    { name: 'period', type: 'text', label: 'Когда проходит' },
    {
      name: 'groups',
      label: 'Группы',
      type: 'array',
      labels: { singular: 'Группа', plural: 'Группы' },
      fields: [
        { name: 'ages', type: 'text', label: 'Возраст', required: true },
        { name: 'schedule', type: 'text', label: 'Дни недели и время', required: true },
        { name: 'location', type: 'text', label: 'Место занятий', required: true },
      ],
    },
    { name: 'fee', label: 'Стоимость и размер абонемента', type: 'text' },
    remainingPlaces,
    url,
  ],
}
export const Reviews: CollectionConfig = {
  ...shared,
  slug: 'reviews',
  labels: { singular: 'Отзыв', plural: 'Отзывы' },
  access: {
    ...publicContent(),
    read: ({ req }): true | Where =>
      req.user
        ? true
        : { and: [{ approved: { equals: true } }, { _status: { equals: 'published' } }] },
  },
  fields: [
    ...importFields,
    title,
    body,
    imagesField(),
    { name: 'signature', label: 'Подпись для публикации', type: 'text' },
    { name: 'year', label: 'Год', type: 'number', min: 1900, max: 9999 },
    program,
    order,
    {
      name: 'approved',
      label: 'Разрешено публиковать',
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
  fields: [
    ...importFields,
    title,
    { ...url, required: true },
    order,
    program,
    { name: 'clip', type: 'upload', relationTo: 'clips', label: 'Файл для просмотра на сайте' },
  ],
}
