'use client'

import { useEffect, useRef, useState, type TouchEvent, type CSSProperties } from 'react'
import type { ViewerFrame } from '@/lib/content/viewer'

const origin = { x: 0, y: 0, scale: 1 }
const clamp = (n: number, limit: number) => Math.min(limit, Math.max(-limit, n))

function gesture(event: TouchEvent) {
  const [a, b = a] = Array.from(event.touches)
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  }
}

export function ViewerImage({
  frame,
  move,
  dismiss,
}: {
  frame: ViewerFrame
  move?: (step: number) => void
  dismiss: () => void
}) {
  const [view, setView] = useState(origin)
  const [failed, setFailed] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const start = useRef<{ touch: ReturnType<typeof gesture>; view: typeof origin } | null>(null)
  const ignoreClick = useRef(false)
  const multiTouch = useRef(false)

  useEffect(() => {
    // Cancel native fling on the stage only. Otherwise Chromium can discard
    // the first tap on a control immediately after a fast swipe.
    const node = stage.current!
    function stopFling(event: globalThis.TouchEvent) {
      const touch = start.current?.touch
      const point = event.touches[0]
      if (!event.cancelable || !touch || !point) return
      if (
        event.touches.length > 1 ||
        Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 8
      )
        event.preventDefault()
    }
    node.addEventListener('touchmove', stopFling, { passive: false })
    return () => node.removeEventListener('touchmove', stopFling)
  }, [])

  function begin(event: TouchEvent) {
    multiTouch.current = event.touches.length > 1
    ignoreClick.current = multiTouch.current || view.scale > 1
    start.current = { touch: gesture(event), view }
  }

  function drag(event: TouchEvent<HTMLDivElement>) {
    const initial = start.current
    const photo = image.current
    if (!initial || !photo) return
    const point = gesture(event)
    const { touch, view: from } = initial
    const dx = point.x - touch.x
    const dy = point.y - touch.y
    if (Math.hypot(dx, dy) > 8) ignoreClick.current = true
    if (!touch.distance && from.scale === 1) return

    // Keep the content beneath the pinch midpoint stationary while zooming.
    const scale = touch.distance
      ? Math.min(4, Math.max(1, (from.scale * point.distance) / touch.distance))
      : from.scale
    const area = event.currentTarget.getBoundingClientRect()
    const change = scale / from.scale - 1
    const x = from.x + dx + change * (from.x + area.left + area.width / 2 - touch.x)
    const y = from.y + dy + change * (from.y + area.top + area.height / 2 - touch.y)
    setView({
      x: clamp(x, (photo.offsetWidth * (scale - 1)) / 2),
      y: clamp(y, (photo.offsetHeight * (scale - 1)) / 2),
      scale,
    })
  }

  function end(event: TouchEvent) {
    const initial = start.current
    if (!initial) return
    if (event.touches.length) {
      start.current = { touch: gesture(event), view }
      return
    }
    start.current = null
    if (multiTouch.current || initial.view.scale > 1 || view.scale > 1) return
    const dx = event.changedTouches[0].clientX - initial.touch.x
    const dy = event.changedTouches[0].clientY - initial.touch.y
    if (dy > 75 && dy > Math.abs(dx) * 1.3) dismiss()
    else if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) move?.(dx > 0 ? -1 : 1)
  }

  return (
    <>
      <div
        ref={stage}
        className="viewer-stage"
        onTouchStart={begin}
        onTouchMove={drag}
        onTouchEnd={end}
        onTouchCancel={() => {
          start.current = null
        }}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') ignoreClick.current = false
        }}
        onClick={(event) => {
          if (ignoreClick.current || view.scale > 1) return
          if (event.target === event.currentTarget) return dismiss()
          if (event.target !== image.current || !move) return
          const box = image.current.getBoundingClientRect()
          move(event.clientX < box.left + box.width / 2 ? -1 : 1)
        }}
      >
        {failed ? (
          <button type="button" className="viewer-retry" onClick={() => setFailed(false)}>
            Фото не загрузилось. Повторить
          </button>
        ) : (
          // Use the existing Payload rendition, including its access-controlled URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={image}
            className="viewer-image"
            src={frame.src}
            alt={frame.alt}
            draggable={false}
            onError={() => setFailed(true)}
            style={
              {
                '--ratio': frame.ratio || 'auto',
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                cursor: view.scale > 1 ? 'move' : move ? 'pointer' : 'default',
              } as CSSProperties
            }
          />
        )}
      </div>
      {view.scale > 1 && (
        <button type="button" className="viewer-reset" onClick={() => setView(origin)}>
          Сбросить масштаб
        </button>
      )}
    </>
  )
}
