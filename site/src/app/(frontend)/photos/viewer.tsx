'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import type { ViewerAlbum, ViewerFrame } from '@/lib/content/viewer'
import { Arrow } from '../journal'
import { ViewerImage } from './viewer-image'

type Group = { frames: (ViewerFrame | null)[]; album?: ViewerAlbum }
type Selection = { index: number; trigger: HTMLButtonElement }
const OpenPhoto = createContext<((selection: Selection) => void) | null>(null)

// No wrapping element: the photos stay direct children of their grids and scroll rails.
export function PhotoGroup({ children, ...group }: Group & { children: ReactNode }) {
  const [selection, select] = useState<Selection | null>(null)
  return (
    <OpenPhoto.Provider value={select}>
      {children}
      {selection &&
        createPortal(
          <Viewer {...group} {...selection} dismiss={() => select(null)} />,
          document.body,
        )}
    </OpenPhoto.Provider>
  )
}

export function PhotoButton({
  index,
  label,
  children,
}: {
  index: number
  label: string
  children: ReactNode
}) {
  const open = useContext(OpenPhoto)
  return (
    <button
      type="button"
      className="photo-trigger"
      data-viewer-index={index}
      aria-haspopup="dialog"
      aria-label={'Открыть фото · ' + (label || index + 1)}
      onClick={(event) => open?.({ index, trigger: event.currentTarget })}
    >
      {children}
    </button>
  )
}

// Cache only metadata for visited pages. Fetch the adjacent batch at a page edge.
function useFrames({ frames, album, index }: Group & { index: number }) {
  const size = album?.pageSize ?? frames.length
  const total = album?.total ?? frames.length
  const firstPage = album?.page ?? 1
  const [current, setCurrent] = useState({
    position: (firstPage - 1) * size + index,
    frame: frames[index]!,
  })
  const [loading, setLoading] = useState(false)
  const [retry, setRetry] = useState<number | null>(null)
  const cache = useRef(new Map<number, Promise<Group['frames']>>())
  const controller = useRef<AbortController | null>(null)
  useEffect(() => {
    const active = new AbortController()
    controller.current = active
    const pages = cache.current
    return () => {
      active.abort()
      pages.clear()
    }
  }, [])

  const load = useCallback(
    (page: number) => {
      const pages = cache.current
      if (!album || page === firstPage) return Promise.resolve(frames)
      const existing = pages.get(page)
      if (existing) return existing
      const url = '/photos/' + encodeURIComponent(album.slug) + '/frames?page=' + page
      const request = fetch(url, { signal: controller.current?.signal, cache: 'no-store' }).then(
        async (response) => {
          if (!response.ok) throw Error('Не удалось загрузить фотографии.')
          const data = await response.json()
          if (
            data.page !== page ||
            data.pageSize !== size ||
            data.total !== total ||
            !Array.isArray(data.frames)
          )
            throw Error('Состав альбома изменился.')
          return data.frames as Group['frames']
        },
      )
      pages.set(page, request)
      request.catch(() => {
        if (pages.get(page) === request) pages.delete(page)
      })
      return request
    },
    [album, firstPage, frames, size, total],
  )

  const { position } = current
  useEffect(() => {
    if (!album) return
    const page = Math.floor(position / size) + 1
    if (position % size >= size - 2 && page * size < total) void load(page + 1)
    if (position % size < 2 && page > 1) void load(page - 1)
  }, [album, load, position, size, total])

  async function move(step: number) {
    if (loading || total < 2) return
    setRetry(null)
    const signal = controller.current?.signal
    let target = position
    try {
      for (let checked = 1; checked < total; checked++) {
        target = (target + step + total) % total
        const page = Math.floor(target / size) + 1
        if (page !== firstPage) setLoading(true)
        const batch = page === firstPage ? frames : await load(page)
        if (signal?.aborted) return
        const frame = batch[target % size]
        if (frame) {
          setCurrent({ position: target, frame })
          return
        }
      }
    } catch {
      if (!signal?.aborted) setRetry(step)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }
  return { ...current, total, move, loading, retry }
}

function Viewer({ trigger, dismiss, ...group }: Selection & Group & { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { position, frame, total, move, loading, retry } = useFrames(group)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => {
      node.close()
      trigger.focus({ preventScroll: true })
    }
  }, [trigger])

  return (
    <dialog
      ref={dialog}
      className="photo-viewer"
      aria-label="Просмотр фотографий"
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          void move(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <button
        type="button"
        className="viewer-close"
        aria-label="Закрыть просмотр"
        onClick={dismiss}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M5 5l14 14M19 5 5 19" />
        </svg>
      </button>
      <ViewerImage
        key={position}
        frame={frame}
        move={total > 1 ? move : undefined}
        dismiss={dismiss}
      />
      {total > 1 && (
        <>
          <button
            type="button"
            className="viewer-prev"
            aria-label="Предыдущая фотография"
            onClick={() => move(-1)}
          >
            <Arrow back />
          </button>
          <button
            type="button"
            className="viewer-next"
            aria-label="Следующая фотография"
            onClick={() => move(1)}
          >
            <Arrow />
          </button>
        </>
      )}
      <div aria-live="polite" aria-atomic="true">
        <span className="viewer-count">
          {position + 1} / {total}
        </span>
        {frame.caption && <div className="viewer-caption">{frame.caption}</div>}
      </div>
      {loading && (
        <span role="status" className="viewer-loading">
          Загружаем фото…
        </span>
      )}
      {retry !== null && (
        <button type="button" className="viewer-retry" onClick={() => move(retry)}>
          Не удалось загрузить фото. Повторить
        </button>
      )}
    </dialog>
  )
}
