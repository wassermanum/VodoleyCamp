'use client'

import { TextField, useOperation } from '@payloadcms/ui'
import type { TextFieldClientProps } from 'payload'

// The stored caption is required, but the server can supply it after upload.
export function MediaCaption(props: TextFieldClientProps) {
  const creating = useOperation() === 'create'
  const hint = creating
    ? 'Можно оставить пустым. При загрузке подберём описание по имени файла.'
    : 'Опишите, что происходит на снимке. Этот текст прочитает экранный диктор.'
  return (
    <TextField
      {...props}
      field={{
        ...props.field,
        required: false,
        admin: {
          ...props.field.admin,
          description: hint,
        },
      }}
    />
  )
}
