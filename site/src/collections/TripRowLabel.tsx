'use client'

import { useRowLabel } from '@payloadcms/ui'

type Item = { text?: string; title?: string; question?: string }

export function TripRowLabel() {
  const { data, rowNumber } = useRowLabel<Item>()
  const label = (data?.title || data?.question || data?.text || '').trim()
  return (
    <span style={{ overflowWrap: 'anywhere' }}>
      {rowNumber != null && String(rowNumber + 1).padStart(2, '0') + '. '}
      {label.length > 95 ? label.slice(0, 94) + '…' : label || 'Новый пункт'}
    </span>
  )
}
