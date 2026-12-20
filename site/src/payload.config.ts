import { News, Courses, Reviews, Videos } from './collections/Community'
import { ru } from '@payloadcms/translations/languages/ru'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { photosForHomepage, photosForPublication } from './collections/publish-photos'
import { Programs } from './collections/Programs'
import { Sessions } from './collections/Sessions'
import { Pages, People, Documents, Homepage, SiteSettings } from './collections/Editorial'
import { Albums, AlbumItems } from './collections/Albums'
import { ArchiveEntries, Clips } from './collections/Archive'
import { Venues } from './collections/Venues'
import { emailTransport, runtime } from './lib/runtime'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const settings = runtime(process.env)
export default buildConfig({
  cookiePrefix: process.env.TRIAL_BUILD === '1' ? 'vodoley-trial' : 'payload',
  i18n: {
    fallbackLanguage: 'ru',
    supportedLanguages: { ru },
    translations: {
      ru: {
        general: {
          addLabel: 'Добавить · {{label}}',
          addNewLabel: 'Добавить · {{label}}',
          creatingNewLabel: 'Новая запись · {{label}}',
          createNewLabel: 'Добавить · {{label}}',
          noLabel: 'Не указано',
          or: 'или',
        },
      },
    },
  },
  serverURL: settings.origin,
  email: emailTransport(process.env),
  admin: {
    user: Users.slug,
    dateFormat: 'dd.MM.yyyy, HH:mm',
    importMap: { baseDir: dirname },
    meta: { titleSuffix: ' · Водолей' },
    components: {
      graphics: { Logo: '/admin/Identity#CampLogo', Icon: '/admin/Identity#CampIcon' },
      beforeNavLinks: ['/admin/Identity#DeskLink'],
      views: {
        dashboard: { Component: '/admin/Dashboard#Dashboard' },
        photoLibrary: { Component: '/admin/PhotoLibrary#PhotoLibrary', path: '/photos' },
      },
    },
  },
  collections: [
    Users,
    Media,
    Venues,
    Programs,
    Sessions,
    Albums,
    AlbumItems,
    Pages,
    People,
    Documents,
    News,
    Courses,
    Reviews,
    Clips,
    Videos,
    ArchiveEntries,
  ]
    .map(photosForPublication)
    .map((collection) => ({
      ...collection,
      admin: { ...collection.admin, hideAPIURL: true },
    })),
  globals: [Homepage, SiteSettings].map(photosForHomepage).map((global) => ({
    ...global,
    admin: { ...global.admin, hideAPIURL: true },
  })),
  editor: lexicalEditor(),
  secret: settings.secret,
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: settings.database },
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
})
