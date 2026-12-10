import type { Field } from 'payload'
const internal = { create: () => false, update: () => false, read: () => false }
export const importFields: Field[] = [
  { type: 'text', name: 'importKey', unique: true, admin: { hidden: true }, access: internal },
  { type: 'text', name: 'importDigest', admin: { hidden: true }, access: internal },
]
