'use client'

import { TextField, useAuth, useFormFields, useOperation } from '@payloadcms/ui'
import type { TextFieldClientProps } from 'payload'
import type { User } from '../payload-types'

// The stored caption is required, but the server can supply it after upload.
export function MediaCaption(props: TextFieldClientProps) {
  const { user } = useAuth<User>()
  const approved = useFormFields(([fields]) => Boolean(fields.approved?.value))
  const creating = useOperation() === 'create'
  const hint = creating
    ? 'Можно оставить пустым. При загрузке подберём описание по имени файла.'
    : 'Опишите, что происходит на снимке. Этот текст прочитает экранный диктор.'
  const status = approved
    ? 'Публикация разрешена.'
    : 'До проверки администратором фото видно только сотрудникам.'
  return (
    <TextField
      {...props}
      field={{
        ...props.field,
        required: false,
        admin: {
          ...props.field.admin,
          description: user?.role === 'admin' ? hint : [hint, status].join(' '),
        },
      }}
    />
  )
}
