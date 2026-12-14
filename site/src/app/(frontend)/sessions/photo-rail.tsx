'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Arrow } from '../journal'

export function PhotoRail({
  title,
  count,
  ornament,
  children,
}: {
  title: string
  ornament?: ReactNode
  count: number
  children: ReactNode
}) {
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  useEffect(() => {
    const node = rail.current
    if (!node) return
    function sync() {
      if (!node) return
      const start = node.scrollLeft < 2
      const end = node.scrollWidth - node.clientWidth - node.scrollLeft < 2
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }))
    }
    const observer = new ResizeObserver(sync)
    observer.observe(node)
    node.addEventListener('scroll', sync)
    sync()
    return () => {
      node.removeEventListener('scroll', sync)
      observer.disconnect()
    }
  }, [count])
  function move(direction: number) {
    const node = rail.current
    if (!node || node.children.length < 2) return
    const [a, b] = node.children
    const step = b.getBoundingClientRect().left - a.getBoundingClientRect().left
    node.scrollBy({ left: step * direction })
  }
  return (
    <div className="trip-gallery" role="group" aria-label={title}>
      <div className="rail-head">
        <span>{title}</span>
        {ornament}
        {!(edges.start && edges.end) && (
          <div className="rail-tools">
            <button
              type="button"
              aria-label={'Предыдущее фото · ' + title}
              aria-disabled={edges.start}
              onClick={() => !edges.start && move(-1)}
            >
              <Arrow back />
            </button>
            <button
              type="button"
              aria-label={'Следующее фото · ' + title}
              aria-disabled={edges.end}
              onClick={() => !edges.end && move(1)}
            >
              <Arrow />
            </button>
          </div>
        )}
      </div>
      <div
        ref={rail}
        className="rail-photos"
        data-count={count}
        role="region"
        aria-label={title}
        tabIndex={0}
      >
        {children}
      </div>
    </div>
  )
}
