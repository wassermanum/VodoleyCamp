import type { Access, AccessArgs, CollectionConfig, Where } from 'payload'

export const staff: Access = ({ req }) => Boolean(req.user)
export const admin: Access = ({ req }) => req.user?.role === 'admin'
export const published: Where = { _status: { equals: 'published' } }

export const publicContent = (parent?: string): CollectionConfig['access'] => ({
  create: staff,
  update: staff,
  delete: admin,
  readVersions: staff,
  read: ({ req }: AccessArgs) =>
    req.user
      ? true
      : parent
        ? { and: [published, { [parent + '._status']: { equals: 'published' } }] }
        : published,
})
