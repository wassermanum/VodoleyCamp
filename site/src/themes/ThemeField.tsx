'use client'
import { useField } from '@payloadcms/ui'
import { themes } from './programs'
export function ThemeField({ path, readOnly }: { path: string; readOnly?: boolean }) {
  const { value, setValue } = useField<string>({ path })
  return (
    <div className="field-type select">
      <label className="field-label" htmlFor={path}>
        Оформление программы
      </label>
      <select
        id={path}
        disabled={readOnly}
        value={value || 'default'}
        onChange={(event) => setValue(event.target.value)}
        style={{ width: '100%', padding: 10 }}
      >
        {Object.entries(themes).map(([key, t]) => (
          <option key={key} value={key}>
            {t.label}
          </option>
        ))}
      </select>
    </div>
  )
}
