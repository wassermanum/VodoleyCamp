'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'

export type Row = {
  id: number
  collection: 'sessions' | 'courses'
  title: string
  period: string
  cost?: string | number | null
  places?: number | null
  draft: boolean
  full?: boolean
  updatedAt: string
}

function Project({ row }: { row: Row }) {
  const [current, setCurrent] = useState(row)
  const [edit, setEdit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const shift = row.collection === 'sessions'
  const path = '/collections/' + row.collection + '/' + row.id
  const cost =
    typeof current.cost === 'number' ? current.cost.toLocaleString('ru-RU') + ' ₽' : current.cost
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const values = new FormData(e.currentTarget)
    const places = values.get('places') === '' ? null : Number(values.get('places'))
    const raw = String(values.get('cost') ?? '').trim()
    const amount = raw ? (shift ? Number(raw) : raw) : null
    if (
      [places, amount].some((v) => typeof v === 'number' && (!Number.isSafeInteger(v) || v < 0))
    ) {
      setError('Введите целые числа от нуля.')
      return
    }
    if (row.full && places && places > 0) {
      setError('Сначала откройте смену и измените статус «Мест нет».')
      return
    }
    const change: Record<string, string | number | null> = {}
    if ((current.cost ?? null) !== amount) change[shift ? 'price' : 'fee'] = amount
    if ((current.places ?? null) !== places) change.remainingPlaces = places
    if (!Object.keys(change).length) {
      setEdit(false)
      setMessage('Изменений нет.')
      return
    }
    const endpoint = '/api/' + row.collection + '/' + row.id + '?depth=0&draft=true'
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const latest = await fetch(endpoint, { cache: 'no-store' })
      if (!latest.ok)
        throw Error('Не удалось открыть проект. Проверьте подключение и вход в админку.')
      const doc = await latest.json()
      if (doc.updatedAt !== current.updatedAt)
        throw Error('Проект уже изменился. Обновите страницу и проверьте данные.')
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...change, _status: 'draft' }),
      })
      const result = await response.json()
      if (!response.ok || !result.doc || result.doc._status !== 'draft')
        throw Error(result.errors?.[0]?.message || 'Проверьте поля в полной форме проекта.')
      setCurrent({
        ...current,
        places: result.doc.remainingPlaces,
        cost: shift ? result.doc.price : result.doc.fee,
        updatedAt: result.doc.updatedAt,
        draft: true,
      })
      setMessage('Черновик сохранён. Откройте проект для публикации.')
      setEdit(false)
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Изменения не сохранены. Повторите попытку.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="camp-project">
      <div className="camp-project-line">
        <div>
          <span className="camp-caption">
            {row.period} · {current.draft ? 'Черновик' : 'Опубликовано'}
          </span>
          <Link prefetch={false} href={'/admin' + path} className="camp-name">
            {row.title}
          </Link>
          {!edit && (
            <div>
              {cost || 'Цена не указана'} ·{' '}
              {row.full
                ? 'Мест нет'
                : current.places == null
                  ? 'Остаток не указан'
                  : 'Свободных мест — ' + current.places}
            </div>
          )}
        </div>
        {!edit && (
          <button
            type="button"
            className="camp-button"
            aria-label={'Цена и места — ' + row.title}
            onClick={() => {
              setMessage('')
              setError('')
              setEdit(true)
            }}
          >
            Цена и места
          </button>
        )}
      </div>
      {edit && (
        <form onSubmit={save} aria-label={'Цена и места — ' + row.title} className="camp-edit">
          <div className="camp-inputs">
            <label>
              {shift ? 'Цена, ₽' : 'Стоимость и период'}
              <input
                name="cost"
                type={shift ? 'number' : 'text'}
                min={shift ? '0' : undefined}
                step={shift ? '1' : undefined}
                defaultValue={current.cost ?? ''}
                disabled={busy}
              />
            </label>
            <label>
              Свободных мест
              <input
                name="places"
                type="number"
                min="0"
                step="1"
                defaultValue={current.places ?? ''}
                disabled={busy}
              />
            </label>
          </div>
          <p className="camp-caption">
            Если количество неизвестно, оставьте поле пустым. При нуле запись недоступна.
          </p>
          <div className="camp-row">
            <button type="submit" className="camp-button camp-primary" disabled={busy}>
              {busy ? 'Сохранение…' : 'Сохранить черновик'}
            </button>
            <button
              type="button"
              className="camp-button"
              disabled={busy}
              onClick={() => {
                setEdit(false)
                setError('')
              }}
            >
              Отмена
            </button>
          </div>
        </form>
      )}
      <div role="status">{message}</div>
      {error && <p role="alert">{error}</p>}
    </li>
  )
}

export function ProjectTable({ rows }: { rows: Row[] }) {
  const [group, setGroup] = useState<Row['collection']>(
    rows.some((r) => r.collection === 'sessions') ? 'sessions' : 'courses',
  )
  return (
    <section className="camp-box">
      <h2>Проекты</h2>
      <div className="camp-groups" role="group" aria-label="Вид проекта">
        {(['sessions', 'courses'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={group === v} onClick={() => setGroup(v)}>
            {v === 'sessions' ? 'Смены и выезды' : 'Городские проекты'}
          </button>
        ))}
      </div>
      {(['sessions', 'courses'] as const).map((v) => {
        const list = rows.filter((r) => r.collection === v)
        return (
          <div key={v} hidden={v !== group}>
            {list.length ? (
              <ul className="camp-list">
                {list.map((row) => (
                  <Project key={row.id + '-' + row.updatedAt} row={row} />
                ))}
              </ul>
            ) : (
              <p>
                {v === 'sessions' ? 'Ближайших смен пока нет.' : 'Городских проектов пока нет.'}
              </p>
            )}
            <Link href={'/admin/collections/' + v} className="camp-more">
              {v === 'sessions' ? 'Все смены и черновики' : 'Все городские проекты'}
            </Link>
          </div>
        )
      })}
    </section>
  )
}
