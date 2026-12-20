'use client'

import { TextField, useAuth, useOperation } from '@payloadcms/ui'
import type { TextFieldClientProps } from 'payload'
import type { User } from '../payload-types'

// The server assigns the required value. Only administrators may suggest a custom URL.
export function AddressField(props: TextFieldClientProps) {
  const { user } = useAuth<User>()
  const creating = useOperation() === 'create'
  if (user?.role !== 'admin') return null

  return (
    <TextField
      {...props}
      field={{
        ...props.field,
        required: false,
        admin: {
          ...props.field.admin,
          placeholder: creating ? 'Создаётся автоматически' : undefined,
          description: creating
            ? 'Можно оставить пустым. Для своего адреса используйте строчные латинские буквы, цифры и дефисы.'
            : 'Адрес можно изменить до первой публикации.',
        },
      }}
    />
  )
}
