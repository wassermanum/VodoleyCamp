'use client'

import Link from 'next/link'
import { useRef, useState, type ChangeEvent } from 'react'

type Result = { name: string; id?: number; error?: string }
export function PhotoInbox({ manager }: { manager: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [results, setResults] = useState<Result[]>([])
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [caption, setCaption] = useState('')
  const [issue, setIssue] = useState('')
  const count = results.filter((item) => item.id).length
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [])
    if (!files.length || busy) return
    event.currentTarget.value = ''
    setResults([])
    setTotal(files.length)
    setBusy(true)
    setIssue('')
    let saved = 0
    // Process the queue sequentially to bound simultaneous image decoding on small servers.
    for (const [index, file] of files.entries()) {
      const name = file.name
      if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type)) {
        setResults((old) => [...old, { name, error: 'Нужен JPG, PNG или WebP.' }])
        continue
      }
      try {
        const body = new FormData()
        body.set('file', file)
        const label = caption.trim()
        body.set(
          '_payload',
          JSON.stringify(
            label ? { alt: files.length === 1 ? label : label + ' · ' + (index + 1) } : {},
          ),
        )
        const response = await fetch('/api/media?depth=0', { method: 'POST', body })
        if (response.status === 401 || response.status === 403) {
          setIssue('Войдите в админку снова и выберите оставшиеся файлы.')
          break
        }
        if (response.status === 413)
          throw Error('Слишком большой файл. Уменьшите размер и повторите загрузку.')
        const result = await response.json()
        if (!response.ok || !result.doc?.id)
          throw Error('Не удалось сохранить файл. Проверьте формат изображения.')
        saved++
        setResults((old) => [...old, { name, id: result.doc.id }])
      } catch (reason) {
        setResults((old) => [
          ...old,
          {
            name,
            error:
              reason instanceof Error &&
              !(reason instanceof TypeError || reason instanceof SyntaxError)
                ? reason.message
                : 'Проверьте соединение и повторите загрузку.',
          },
        ])
      }
    }
    setBusy(false)
    if (saved === files.length) setCaption('')
  }
  return (
    <section className="camp-box camp-inbox">
      <h2>Загрузить фотографии</h2>
      <p>Выберите один или несколько файлов JPG, PNG или WebP. Они появятся в медиатеке.</p>
      <label>
        Подпись <span className="camp-caption">по желанию</span>
        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Например, летний поход"
          disabled={busy}
        />
      </label>
      <input
        type="file"
        ref={input}
        hidden
        multiple
        accept="image/jpeg,image/png,image/webp"
        aria-label="Фотографии для медиатеки"
        onChange={upload}
        disabled={busy}
      />
      <button
        className="camp-button camp-primary"
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? 'Загрузка…' : 'Выбрать фотографии'}
      </button>
      <div role="status">
        {total > 0 && (
          <p>
            {busy ? 'Обработано ' + results.length : 'Загружено ' + count} из {total}
          </p>
        )}
      </div>
      {issue && <p role="alert">{issue}</p>}
      {!!results.length && (
        <ul className="camp-results">
          {results.map((r, i) => (
            <li key={i}>
              {r.id ? (
                <Link prefetch={false} href={'/admin/collections/media/' + r.id}>
                  {r.name}
                </Link>
              ) : (
                <span role="alert">
                  {r.name} — {r.error}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="camp-caption">
        {manager
          ? 'После загрузки проверьте подпись и разрешите публикацию в карточке фотографии.'
          : 'Для показа на сайте администратор должен разрешить публикацию. Затем выберите фото в проекте или альбоме.'}
      </p>
      <Link href="/admin/collections/media" className="camp-more">
        Открыть медиатеку
      </Link>
    </section>
  )
}
