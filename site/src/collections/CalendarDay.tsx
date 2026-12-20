'use client'

import {
  DefaultCell,
  FieldDescription,
  FieldError,
  FieldLabel,
  useField,
  useFormFields,
  withCondition,
} from '@payloadcms/ui'
import type { DefaultCellComponentProps, TextFieldClientProps } from 'payload'
import type { Session } from '@/payload-types'
import { isCalendarDay, projectPeriod } from '../lib/content/calendar'

// The browser displays a local calendar but its value is a calendar day, never an instant.
export const CalendarDay = withCondition(function CalendarDay({
  field,
  path: pathFromProps,
  readOnly,
  inputRef,
}: TextFieldClientProps) {
  const { path, value, setValue, disabled, showError } = useField<string | null>({
    potentiallyStalePath: pathFromProps,
  })
  const start = useFormFields(([fields]) => fields.startDay?.value)
  const min =
    path === 'endDay' && typeof start === 'string' && isCalendarDay(start) ? start : undefined
  const id = 'field-' + path
  return (
    <div
      className={'field-type text' + (showError ? ' error' : '')}
      style={{ minWidth: 0, flex: '1 1 0' }}
    >
      <FieldLabel
        htmlFor={id}
        path={path}
        label={path === 'startDay' ? 'Начало смены' : field.label}
        required={field.required}
      />
      <div className="field-type__wrap">
        <FieldError path={path} showError={showError} />
        <input
          ref={inputRef}
          type="date"
          id={id}
          name={path}
          value={value ?? ''}
          disabled={readOnly || disabled}
          min={min}
          max="9999-12-31"
          aria-invalid={showError}
          aria-describedby={field.admin?.description ? id + '-hint' : undefined}
          onChange={(e) => setValue(e.currentTarget.value || null)}
        />
      </div>
      {field.admin?.description && (
        <div id={id + '-hint'}>
          <FieldDescription path={path} description={field.admin.description} />
        </div>
      )}
    </div>
  )
})

export function SessionPeriodCell(props: DefaultCellComponentProps) {
  const session = props.rowData as Session
  // ICU date-range punctuation differs between Node and browsers. Use a fixed
  // calendar format in this compact table so the hydrated cell matches the HTML.
  const day = (date: string) => date.split('-').reverse().join('.')
  const period =
    session.startDay &&
    session.endDay &&
    isCalendarDay(session.startDay) &&
    isCalendarDay(session.endDay)
      ? session.startDay === session.endDay
        ? day(session.startDay)
        : day(session.startDay) + ' – ' + day(session.endDay)
      : projectPeriod(session)
  return <DefaultCell {...props} cellData={period} />
}
