'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { seasons } from '../lib/content/calendar'
import { blank, PhotoTags, tagValues, type Options, type Tags } from './PhotoTags'
import type { Media } from '@/payload-types'

type Page = { docs: Media[]; totalDocs: number; totalPages: number }
type Props = {
  options: Options
  excludeIds: number[]
  disabled?: boolean
  onAdd?: (files: { id: number; alt: string }[]) => Promise<void> | void
  revision: number
  onRefresh: () => void
}

function queryFor(page: number, search: string, { year, season, project }: Tags) {
  const params = new URLSearchParams({ depth: '0', sort: '-id', limit: '24', page: String(page) })
  if (search.trim())
    ['alt', 'filename'].forEach((field, i) =>
      params.set('where[or][' + i + '][' + field + '][contains]', search.trim()),
    )
  const filter = (field: string, v: string) => {
    if (v)
      params.set(
        'where[' + field + '][' + (v === 'none' ? 'exists' : 'equals') + ']',
        v === 'none' ? 'false' : v,
      )
  }
  filter('photoYear', year)
  filter('photoSeason', season)
  if (project === 'none') {
    filter('photoProgram', 'none')
    filter('photoCourse', 'none')
  } else if (project) {
    const [type, id] = project.split(':')
    filter(type === 'course' ? 'photoCourse' : 'photoProgram', id)
  }
  return '/api/media?' + params.toString()
}

export function PhotoBrowser({ options, excludeIds, disabled, onAdd, revision, onRefresh }: Props) {
  const [filters, setFilters] = useState(blank)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selection, setSelection] = useState<Media[]>([])
  const [editing, setEditing] = useState(false)
  const [tags, setTags] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const query = queryFor(page, search, filters)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    const delay = setTimeout(async () => {
      try {
        const res = await fetch(query, { signal, cache: 'no-store' })
        if (!res.ok) throw Error()
        const data: Page = await res.json()
        if (!signal.aborted) {
          if (page > Math.max(data.totalPages, 1)) {
            setPage(1)
            return
          }
          setResult(data)
          setError('')
        }
      } catch {
        if (!signal.aborted) setError('Не удалось получить фотографии.')
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }, 180)
    return () => {
      clearTimeout(delay)
      controller.abort()
    }
  }, [query, page, revision])

  const blocked = new Set(excludeIds)
  const chosen = selection.filter((p) => !blocked.has(p.id))
  const ids = new Set(chosen.map((p) => p.id))
  const found = (result?.docs ?? []).filter((p) => !blocked.has(p.id))
  const all = found.length > 0 && found.every((p) => ids.has(p.id))
  const locked = disabled || busy
  const filter = (v: Tags, q: string, n = 1) => {
    if (queryFor(n, q, v) !== query) setLoading(true)
    setFilters(v)
    setSearch(q)
    setPage(n)
    setMessage('')
  }
  const select = (next: Media[]) => {
    setSelection(next)
    setMessage('')
    setFailure('')
    if (!next.length) {
      setEditing(false)
      setTags(blank)
    }
  }
  async function submit() {
    if (!chosen.length || locked) return
    setFailure('')
    if (
      tags.year &&
      (!Number.isInteger(Number(tags.year)) || Number(tags.year) < 1900 || Number(tags.year) > 9999)
    ) {
      setFailure('Проверьте год съёмки.')
      return
    }
    setBusy(true)
    const saved = new Set<number>()
    try {
      if (onAdd) {
        await onAdd(chosen.map(({ id, alt }) => ({ id, alt })))
        setMessage('Добавлено в альбом — ' + chosen.length + '. Сохраните изменения в альбоме.')
      } else {
        const changes = tagValues(tags)
        if (!Object.keys(changes).length) {
          setFailure('Выберите, что изменить.')
          return
        }
        // Limit query length and simultaneous server writes for large selections.
        for (let start = 0; start < chosen.length; start += 40) {
          const batch = chosen.slice(start, start + 40)
          const res = await fetch(
            '/api/media?depth=0&where[id][in]=' + batch.map((p) => p.id).join(','),
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(changes),
            },
          )
          const data = await res.json()
          for (const doc of data.docs ?? []) if (ids.has(doc.id)) saved.add(doc.id)
          if (!res.ok || data.errors?.length || !batch.every((p) => saved.has(p.id))) throw Error()
        }
        setMessage('Обновлено фотографий — ' + saved.size + '.')
        setTags(blank)
        onRefresh()
      }
      setSelection([])
      setEditing(false)
    } catch {
      setFailure(
        onAdd
          ? 'Не удалось добавить снимки. Повторите выбор.'
          : 'Обновлено ' +
              saved.size +
              ' из ' +
              count +
              '. Проверьте оставшиеся фотографии и повторите сохранение.',
      )
      if (!onAdd) {
        setSelection(chosen.filter((p) => !saved.has(p.id)))
        onRefresh()
      }
    } finally {
      setBusy(false)
    }
  }
  const count = chosen.length
  const names = new Map<string, string>()
  for (const p of options.programs) names.set('p' + p.id, p.title)
  for (const c of options.courses) names.set('c' + c.id, c.title)
  return (
    <section className="photo-browser" aria-label="Поиск фотографий">
      <div className="photo-header">
        <label>
          Поиск
          <input
            type="search"
            value={search}
            placeholder="Описание или имя файла"
            onChange={(e) => filter(filters, e.target.value)}
          />
        </label>
        <PhotoTags
          mode="filter"
          options={options}
          value={filters}
          change={(v) => filter(v, search)}
        />
        <button type="button" className="photo-link" onClick={() => filter(blank, '')}>
          Сбросить
        </button>
      </div>
      <div className="photo-actions">
        <strong role="status">
          {loading
            ? 'Ищем…'
            : error
              ? ''
              : 'Найдено — ' + (result?.totalDocs ?? 0).toLocaleString('ru-RU')}
        </strong>
        {!error && found.length > 0 && (
          <button
            type="button"
            disabled={locked || loading}
            onClick={() => {
              const current = new Set(found.map((r) => r.id))
              select(
                all
                  ? chosen.filter((r) => !current.has(r.id))
                  : [...chosen, ...found.filter((r) => !ids.has(r.id))],
              )
            }}
          >
            {all ? 'Снять выбор на странице' : 'Выбрать страницу'}
          </button>
        )}
        {count > 0 && (
          <>
            <button
              type="button"
              className="photo-main"
              disabled={locked}
              onClick={() => (onAdd ? void submit() : setEditing((v) => !v))}
            >
              {onAdd ? 'Добавить в альбом' : 'Изменить данные'} ({count})
            </button>
            <button type="button" disabled={locked} onClick={() => select([])}>
              Снять весь выбор
            </button>
          </>
        )}
      </div>
      {editing && count > 0 && (
        <fieldset className="photo-editor" disabled={locked}>
          <legend>Для выбранных фото ({count})</legend>
          <PhotoTags mode="edit" value={tags} change={setTags} options={options} />
          <p className="photo-hint">
            Пустые поля сохранят прежние значения. Выбранный проект заменит прежнюю привязку.
          </p>
          <button type="button" className="photo-main" onClick={() => void submit()}>
            {busy ? 'Сохраняем…' : 'Применить к выбранным'}
          </button>
        </fieldset>
      )}
      {message && <p role="status">{message}</p>}
      {failure && <p role="alert">{failure}</p>}
      {error ? (
        <p role="alert">
          {error}{' '}
          <button type="button" onClick={onRefresh}>
            Повторить
          </button>
        </p>
      ) : !loading && !result?.totalDocs ? (
        <p>По этим условиям снимков нет. Попробуйте изменить фильтры.</p>
      ) : (
        <div className="photo-grid" aria-busy={loading}>
          {result?.docs.map((photo) => {
            const used = blocked.has(photo.id)
            const mark = ids.has(photo.id)
            const src = photo.sizes?.thumbnail?.url || photo.url
            const project = [
              names.get('p' + photo.photoProgram),
              names.get('c' + photo.photoCourse),
            ]
              .filter(Boolean)
              .join(' · ')
            const when = [photo.photoSeason && seasons[photo.photoSeason], photo.photoYear]
              .filter(Boolean)
              .join(' ')
            const info = [when, project].filter(Boolean).join(' · ')
            // Put the frame number first so adjacent archive tiles stay distinguishable.
            const label = photo.alt.replace(
              /^(.+) · (фото \d+|обложка)$/i,
              (_, title, frame) => frame[0].toUpperCase() + frame.slice(1) + ' · ' + title,
            )
            return (
              <div
                key={photo.id}
                className={'photo-tile' + (used ? ' used' : mark ? ' chosen' : '')}
              >
                <button
                  type="button"
                  aria-pressed={mark || used}
                  disabled={used || locked || loading}
                  onClick={() =>
                    select(mark ? chosen.filter((r) => r.id !== photo.id) : [...chosen, photo])
                  }
                >
                  <span className="photo-image">
                    {/* Private archive requests must keep the original session, without a shared image proxy. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src && <img src={src} loading="lazy" decoding="async" alt="" />}
                    <span className="photo-check" aria-hidden="true">
                      {used ? 'В альбоме' : mark ? '✓' : ''}
                    </span>
                  </span>
                  <strong title={photo.alt}>{label}</strong>
                  <small title={info}>{info || photo.filename}</small>
                </button>
                {!onAdd && (
                  <Link
                    href={'/admin/collections/media/' + photo.id}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={'Карточка фото — ' + photo.alt}
                  >
                    Открыть карточку ↗
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      )}
      {!error && result && result.totalPages > 1 && (
        <div className="photo-pages">
          <button
            type="button"
            disabled={loading || page <= 1}
            onClick={() => filter(filters, search, page - 1)}
          >
            Назад
          </button>
          <span>
            {page} из {result.totalPages}
          </span>
          <button
            type="button"
            disabled={loading || page >= result.totalPages}
            onClick={() => filter(filters, search, page + 1)}
          >
            Дальше
          </button>
        </div>
      )}
    </section>
  )
}
