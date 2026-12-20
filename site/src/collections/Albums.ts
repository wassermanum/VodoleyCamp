import { protectSlug } from './guards'
import { assignAddress, automaticAddress } from './addresses'
import { importFields } from './import-fields'
import type { CollectionConfig, PayloadRequest, Where } from 'payload'
import { APIError } from 'payload'
import { publicContent } from '../access/content'
import { validBookingURL } from '../lib/content/calendar'

function relationID(value?: number | { id: number } | null) {
  return typeof value === 'object' ? value?.id : value
}
async function clearIndex(album: number, req: PayloadRequest) {
  await req.payload.delete({
    collection: 'album-items',
    where: { album: { equals: album } },
    req,
    overrideAccess: true,
  })
}
export const Albums: CollectionConfig = {
  slug: 'albums',
  labels: { singular: 'Фотоальбом', plural: 'Фотоальбомы' },
  admin: {
    useAsTitle: 'title',
    group: 'Файлы и альбомы',
    description:
      'Альбом появится в разделе «Фото и видео» после публикации, когда в нём будет хотя бы один разрешённый снимок.',
    preview: (doc) => (doc.id ? '/preview/albums/' + doc.id : null),
    defaultColumns: ['title', 'year', 'program', '_status'],
  },
  versions: { drafts: true },
  access: {
    ...publicContent(),
    read: ({ req }): true | Where =>
      req.user
        ? true
        : {
            and: [
              { _status: { equals: 'published' } },
              {
                or: [
                  { and: [{ general: { equals: true } }, { program: { exists: false } }] },
                  { 'program._status': { equals: 'published' } },
                ],
              },
            ],
          },
  },
  fields: [
    ...importFields,
    { name: 'title', type: 'text', label: 'Название альбома', required: true },
    {
      name: 'year',
      type: 'number',
      label: 'Год съёмки',
      required: true,
      index: true,
      defaultValue: () => new Date().getFullYear(),
      admin: { step: 1 },
      validate: (v: number | null | undefined) =>
        Boolean(v && Number.isInteger(v) && v >= 1900 && v <= 9999) || 'Введите год съёмки.',
    },
    {
      name: 'general',
      type: 'checkbox',
      label: 'Общий альбом без привязки к программе',
      defaultValue: false,
    },
    {
      name: 'program',
      type: 'relationship',
      label: 'Программа',
      relationTo: 'programs',
      index: true,
      admin: {
        condition: (data) => !data.general || Boolean(data.program),
        description: 'Выберите программу или отметьте выше, что это общий альбом.',
      },
    },
    {
      name: 'session',
      type: 'relationship',
      label: 'Конкретная смена этой программы',
      relationTo: 'sessions',
      admin: {
        condition: (data) => Boolean(data.program || data.session),
        description: 'Если фотографии относятся ко всей программе, оставьте поле пустым.',
      },
      filterOptions: ({ siblingData }) => {
        const program = relationID((siblingData as { program?: number }).program)
        return program ? { program: { equals: program } } : false
      },
    },
    { name: 'description', type: 'textarea', label: 'Описание альбома' },
    {
      name: 'photos',
      type: 'array',
      label: 'Фотографии',
      labels: { singular: 'Фотография', plural: 'Фотографии' },
      admin: { description: 'Снимки можно перетаскивать, чтобы изменить их порядок.' },
      access: { read: ({ req }) => Boolean(req.user) },
      fields: [
        { name: 'file', type: 'upload', label: 'Фотография', relationTo: 'media', required: true },
        { name: 'caption', type: 'text', label: 'Подпись под снимком' },
      ],
    },
    {
      name: 'cover',
      type: 'upload',
      label: 'Обложка альбома',
      relationTo: 'media',
      admin: {
        description:
          'Можно оставить пустым. При создании альбома первый снимок станет обложкой, если он уже разрешён к показу.',
      },
    },
    {
      name: 'sourceURL',
      type: 'text',
      label: 'Ссылка на исходный альбом',
      access: {
        create: ({ req }) => req.user?.role === 'admin',
        update: ({ req }) => req.user?.role === 'admin',
      },
      admin: {
        position: 'sidebar',
        condition: (_data, _siblings, { user }) => user?.role !== 'editor',
      },
      validate: (v: string | undefined | null) =>
        !v || validBookingURL(v) || 'Вставьте полную ссылку, начинающуюся с https://',
    },
    automaticAddress,
  ],
  hooks: {
    beforeValidate: [assignAddress],
    beforeChange: [
      protectSlug,
      async ({ data, originalDoc, req, operation }) => {
        const session = relationID(data.session === undefined ? originalDoc?.session : data.session)
        const program = relationID(data.program === undefined ? originalDoc?.program : data.program)
        const general = data.general ?? originalDoc?.general
        if (general && (session || program))
          throw new APIError('Чтобы сделать альбом общим, уберите смену и программу.', 400)
        if ((data._status ?? originalDoc?._status) === 'published' && !general && !program)
          throw new APIError('Укажите программу или отметьте «Общий альбом».', 400)
        if (session && program) {
          const linked = await req.payload.findByID({
            collection: 'sessions',
            id: session,
            draft: (data._status ?? originalDoc?._status) === 'draft',
            depth: 0,
            req,
          })
          if (relationID(linked.program) !== program)
            throw new APIError('Выберите смену указанной программы.', 400)
        }
        const photos = data.photos as { file?: number }[] | undefined
        if (photos) {
          const ids = photos.map((p) => relationID(p.file)).filter(Boolean)
          if (new Set(ids).size !== ids.length)
            throw new APIError('Этот файл уже есть в альбоме.', 400)
          const first = relationID(photos[0]?.file)
          if (operation === 'create' && req.user && !data.importKey && !data.cover && first) {
            const photo = await req.payload.findByID({
              collection: 'media',
              id: first,
              req,
              depth: 0,
              overrideAccess: false,
              select: { approved: true },
            })
            if (photo.approved) data.cover = first
          }
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        // Only a publication replaces the public index. Drafts remain in Payload versions.
        if (doc._status !== 'published') return
        const published = await req.payload.findByID({
          collection: 'albums',
          id: doc.id,
          draft: false,
          overrideAccess: true,
          depth: 0,
          select: { photos: true },
          req,
        })
        await clearIndex(doc.id, req)
        for (const [position, photo] of (published.photos ?? []).entries()) {
          await req.payload.create({
            collection: 'album-items',
            overrideAccess: true,
            req,
            data: {
              album: doc.id,
              file: relationID(photo.file)!,
              position,
              caption: photo.caption,
            },
          })
        }
      },
    ],
    beforeDelete: [async ({ id, req }) => clearIndex(Number(id), req)],
  },
}
export const AlbumItems: CollectionConfig = {
  slug: 'album-items',
  admin: { hidden: true },
  access: {
    create: () => false,
    update: () => false,
    delete: () => false,
    read: ({ req }): true | Where =>
      req.user
        ? true
        : {
            and: [
              { 'album._status': { equals: 'published' } },
              {
                or: [
                  {
                    and: [
                      { 'album.general': { equals: true } },
                      { 'album.program': { exists: false } },
                    ],
                  },
                  { 'album.program._status': { equals: 'published' } },
                ],
              },
              { 'file.approved': { equals: true } },
            ],
          },
  },
  indexes: [
    { fields: ['album', 'file'], unique: true },
    { fields: ['album', 'position'], unique: true },
  ],
  fields: [
    { name: 'album', type: 'relationship', relationTo: 'albums', required: true },
    { name: 'file', type: 'upload', relationTo: 'media', required: true },
    { name: 'position', type: 'number', required: true },
    { name: 'caption', type: 'text' },
  ],
}
