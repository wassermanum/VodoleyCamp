'use client'

import {
  useDocumentInfo,
  useForm,
  useFormFields,
  useFormInitializing,
  useFormProcessing,
} from '@payloadcms/ui'
import type { ArrayFieldClientProps, FormState } from 'payload'
import { generateObjectIdHex } from 'payload/shared'
import { useMemo } from 'react'
import { PhotoPicker } from './PhotoPicker'

function positiveNumber(value: unknown) {
  const raw = value && typeof value === 'object' && 'id' in value ? value.id : value
  const number = typeof raw === 'string' ? Number(raw) : raw
  return typeof number === 'number' && Number.isSafeInteger(number) && number > 0
    ? number
    : undefined
}

function fileIds(fields: FormState, path: string) {
  const ids: number[] = []
  fields[path]?.rows?.forEach((_, index) => {
    const file = positiveNumber(fields[`${path}.${index}.file`]?.value)
    if (file) ids.push(file)
  })
  return ids
}

function newField(value: string | number | null) {
  return { initialValue: value, value, valid: true, passesCondition: true }
}

export function AlbumBatch({ path, readOnly }: ArrayFieldClientProps) {
  const { dispatchFields, getFields, setModified } = useForm()
  const { setUploadStatus } = useDocumentInfo()
  const processing = useFormProcessing()
  const initializing = useFormInitializing()
  const year = useFormFields(([fields]) => {
    const value = positiveNumber(fields.year?.value)
    return value && value >= 1900 && value <= 9999 ? value : undefined
  })
  const program = useFormFields(([fields]) => positiveNumber(fields.program?.value))
  const session = useFormFields(([fields]) => positiveNumber(fields.session?.value))
  const albumDefaults = useMemo(() => ({ year, program, session }), [year, program, session])

  // Only refresh the picker when the selection changes, not on each caption keystroke.
  const selection = useFormFields(([fields]) => fileIds(fields, path).join(','))
  const excludeIds = useMemo(() => (selection ? selection.split(',').map(Number) : []), [selection])

  function add(files: { id: number; caption?: string }[]) {
    // Rows may have been reordered, removed or added while the uploads were in flight.
    const fields = getFields()
    const existing = new Set(fileIds(fields, path))
    const rows = [...(fields[path]?.rows ?? [])]
    const patch: FormState = {}
    for (const file of files) {
      if (existing.has(file.id)) continue
      existing.add(file.id)
      const id = generateObjectIdHex()
      const row = `${path}.${rows.length}`
      rows.push({ id })
      patch[`${row}.id`] = newField(id)
      patch[`${row}.file`] = newField(file.id)
      patch[`${row}.caption`] = newField(file.caption || null)
    }
    if (rows.length === (fields[path]?.rows?.length ?? 0)) return

    // Payload serializes the nested fields. The array's own value is just its row count.
    patch[path] = { ...fields[path], disableFormData: true, rows, value: rows.length }
    dispatchFields({ type: 'UPDATE_MANY', formState: patch })
    setModified(true)
  }

  if (readOnly) return null
  return (
    <PhotoPicker
      albumDefaults={albumDefaults}
      disabled={processing || initializing}
      excludeIds={excludeIds}
      onAdd={add}
      onUploadingChange={(busy) => setUploadStatus?.(busy ? 'uploading' : 'idle')}
    />
  )
}
