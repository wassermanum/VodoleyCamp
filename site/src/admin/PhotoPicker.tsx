'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { PhotoTags, tagValues, type Options, type Tags } from './PhotoTags'
import { PhotoBrowser } from './PhotoBrowser'

type Photo = { id: number; alt: string; caption?: string }
type Result = { name: string; id?: number; error?: string }
type Props = {
  albumDefaults?: { year?: number; program?: number; session?: number }
  onAdd?: (files: Photo[]) => Promise<void> | void
  excludeIds?: number[]
  disabled?: boolean
  onUploadingChange?: (busy: boolean) => void
  library?: boolean
}
const emptyOptions: Options = { years: [], programs: [], courses: [] }

class LoginExpired extends Error {}

async function send(file: File, tags: Tags, alt: string, signal: AbortSignal): Promise<Photo> {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
    throw Error('Нужен JPG, PNG или WebP.')
  const body = new FormData()
  body.set('file', file)
  body.set('_payload', JSON.stringify({ ...tagValues(tags), ...(alt && { alt }) }))
  const response = await fetch('/api/media?depth=0', { method: 'POST', body, signal })
  if (response.status === 401 || response.status === 403)
    throw new LoginExpired('Сеанс завершён. Войдите снова.')
  if (response.status === 413) throw Error('Уменьшите размер файла.')
  if (!response.ok) throw Error('Не удалось загрузить. Проверьте изображение.')
  const { doc } = await response.json()
  if (!doc?.id) throw Error('Не удалось сохранить файл.')
  return { id: doc.id, alt: doc.alt, caption: alt || undefined }
}

export function PhotoPicker({
  albumDefaults,
  onAdd,
  excludeIds = [],
  disabled,
  onUploadingChange,
  library,
}: Props) {
  const [browse, setBrowse] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [total, setTotal] = useState(0)
  const [results, setResults] = useState<Result[]>([])
  const [issue, setIssue] = useState('')
  const [caption, setCaption] = useState('')
  const [overrides, setOverrides] = useState<Partial<Tags>>({})
  const [revision, setRevision] = useState(0)
  const [options, setOptions] = useState<Options>(emptyOptions)
  const [loadError, setLoadError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const stop = useRef(false)
  const [stopping, setStopping] = useState(false)
  useEffect(
    () => () => {
      active.current?.abort()
    },
    [],
  )
  const session = albumDefaults?.session
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/media/library-options' + (session ? '?session=' + session : ''), {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (!controller.signal.aborted) {
          setOptions({ ...data, session })
          setLoadError(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true)
      })
    return () => controller.abort()
  }, [session, revision])
  const defaults: Tags = {
    year: String(albumDefaults?.year ?? new Date().getFullYear()),
    season: session && options.session === session ? options.season || '' : '',
    project: albumDefaults?.program ? 'program:' + albumDefaults.program : '',
  }
  const tags = { ...defaults, ...overrides }
  const count = results.filter((item) => item.id).length
  const waitForSeason = Boolean(
    session && options.session !== session && overrides.season === undefined,
  )

  async function upload(files: File[]) {
    if (active.current || !files.length || disabled) return
    setIssue('')
    if (waitForSeason) {
      setIssue('Дождитесь загрузки сезона смены или выберите сезон вручную.')
      return
    }
    if (tags.year && (!/^[1-9]\d{3}$/.test(tags.year) || Number(tags.year) < 1900)) {
      setIssue('Укажите год съёмки от 1900 до 9999 или оставьте поле пустым.')
      return
    }
    const controller = new AbortController()
    active.current = controller
    stop.current = false
    setStopping(false)
    setBusy(true)
    onUploadingChange?.(true)
    setResults([])
    setTotal(files.length)
    const saved: Photo[] = []
    try {
      // Decode one photo at a time. Never resubmit the successful part of a mixed batch.
      for (const [index, file] of files.entries()) {
        if (stop.current || controller.signal.aborted) break
        const name = file.name
        try {
          const alt =
            caption.trim() + (caption.trim() && files.length > 1 ? ' · ' + (index + 1) : '')
          const photo = await send(file, tags, alt, controller.signal)
          saved.push(photo)
          setResults((old) => [...old, { name, id: photo.id }])
        } catch (reason) {
          const error =
            reason instanceof Error &&
            !(reason instanceof TypeError || reason instanceof SyntaxError)
              ? reason.message
              : 'Проверьте соединение и повторите загрузку.'
          setResults((old) => [...old, { name, error }])
          if (reason instanceof LoginExpired) break
        }
      }
      if (controller.signal.aborted) return
      if (saved.length) {
        setRevision((v) => v + 1)
        if (onAdd) await onAdd(saved)
      }
      if (saved.length === files.length) setCaption('')
    } catch {
      setIssue(
        'Файлы в медиатеке. Чтобы добавить их в альбом, выберите их во вкладке «Из медиатеки».',
      )
    } finally {
      active.current = null
      if (!controller.signal.aborted) {
        setBusy(false)
        onUploadingChange?.(false)
      }
    }
  }

  return (
    <div
      className={'photo-tools' + (onAdd ? ' photo-album' : '')}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
          event.preventDefault()
      }}
    >
      {onAdd && (
        <div className="photo-switch" role="group" aria-label="Добавить фотографии">
          <button
            type="button"
            disabled={busy || disabled}
            aria-pressed={!browse}
            onClick={() => setBrowse(false)}
          >
            С компьютера
          </button>
          <button
            type="button"
            disabled={busy || disabled}
            aria-pressed={browse}
            onClick={() => setBrowse(true)}
          >
            Из медиатеки
          </button>
        </div>
      )}
      {loadError && (
        <p role="alert">
          Не удалось загрузить список проектов.{' '}
          <button type="button" onClick={() => setRevision((v) => v + 1)}>
            Повторить
          </button>
        </p>
      )}
      {!browse && (
        <>
          <fieldset
            disabled={disabled || busy}
            className={'photo-upload' + (library ? ' photo-wide' : '')}
          >
            <div className="photo-description">
              <label>
                {onAdd ? 'Подпись под снимками' : 'Описание фото'} <span>по желанию</span>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Например, песни у костра"
                />
              </label>
              <details open={loadError || undefined}>
                <summary>
                  {library ? 'Данные новых снимков' : 'Год, сезон и проект'}
                  {tags.year ? ' · ' + tags.year : ''}
                </summary>
                <PhotoTags
                  mode="upload"
                  options={options}
                  value={tags}
                  change={(next) => {
                    const delta = { ...overrides }
                    for (const key of Object.keys(tags) as (keyof Tags)[])
                      if (next[key] !== tags[key]) delta[key] = next[key]
                    setOverrides(delta)
                  }}
                />
              </details>
            </div>
            <input
              ref={input}
              hidden
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              aria-label="Фотографии для медиатеки"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? [])
                event.currentTarget.value = ''
                void upload(files)
              }}
            />
            <button
              type="button"
              className={'photo-drop' + (drag ? ' dragging' : '')}
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                if (!busy && !disabled) {
                  e.dataTransfer.dropEffect = 'copy'
                  setDrag(true)
                }
              }}
              onDragLeave={(e) => {
                if (
                  !(e.relatedTarget instanceof Node) ||
                  !e.currentTarget.contains(e.relatedTarget)
                )
                  setDrag(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                void upload(Array.from(e.dataTransfer.files))
              }}
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" />
              </svg>
              <strong>
                {busy ? 'Загрузка…' : drag ? 'Отпустите фотографии' : 'Выбрать фотографии'}
              </strong>
              <span>или перетащите сюда JPG, PNG, WebP</span>
            </button>
          </fieldset>
          <p className="photo-hint">
            Новые фото сразу доступны по ссылке.
            {onAdd ? ' Сохраните альбом, чтобы закрепить снимки.' : ''}
          </p>
          {busy && total > 1 && (
            <button
              type="button"
              disabled={stopping}
              onClick={() => {
                stop.current = true
                setStopping(true)
              }}
            >
              {stopping ? 'Завершаем текущий файл…' : 'Остановить после этого файла'}
            </button>
          )}
          <div role="status">
            {total > 0 && (
              <>
                {busy
                  ? 'Обработано ' + results.length
                  : (onAdd && !issue ? 'Добавлено в альбом ' : 'Загружено ') + count}{' '}
                из {total}
                {busy && <progress value={results.length} max={total} aria-label="Ход загрузки" />}
              </>
            )}
          </div>
          {issue && <p role="alert">{issue}</p>}
          {!busy && stopping && results.length < total && (
            <p>Загрузка остановлена. Осталось файлов — {total - results.length}.</p>
          )}
          {results.length > 0 && (
            <div className="photo-results">
              {results
                .filter((r) => r.error)
                .map((r, i) => (
                  <div key={i} role="alert">
                    {r.name} — {r.error}
                  </div>
                ))}
              {count > 0 && (
                <details>
                  <summary>Загруженные файлы ({count})</summary>
                  {results.map(
                    (r) =>
                      r.id && (
                        <Link
                          key={r.id}
                          href={'/admin/collections/media/' + r.id}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {r.name}
                        </Link>
                      ),
                  )}
                </details>
              )}
            </div>
          )}
        </>
      )}
      {(browse || library) && (
        <PhotoBrowser
          options={options}
          excludeIds={excludeIds}
          disabled={disabled || busy}
          onAdd={onAdd}
          revision={revision}
          onRefresh={() => setRevision((v) => v + 1)}
        />
      )}
    </div>
  )
}
