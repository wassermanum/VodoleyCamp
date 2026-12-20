'use client'

import { type ReactNode, useRef, useState } from 'react'
import { Arrow } from './journal'

type Frame = { label: string; image: ReactNode; wide: boolean }

export function Postcard({ slides, fallback }: { slides: Frame[]; fallback: ReactNode }) {
  const [index, setIndex] = useState(0)
  const touch = useRef<number | null>(null)
  const swiped = useRef(false)
  const active = slides[index] ?? slides[0]
  function move(delta: number) {
    if (slides.length > 1) setIndex((i) => (i + delta + slides.length) % slides.length)
  }
  return (
    <figure className="postcard" aria-label="Из лагерного дневника">
      <div
        className={'postcard-art' + (active?.wide ? ' wide-banner' : '')}
        onPointerDown={() => {
          swiped.current = false
        }}
        onClickCapture={(event) => {
          if (event.detail && swiped.current) event.stopPropagation()
        }}
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 ? e.touches[0].clientX : null
        }}
        onTouchEnd={(e) => {
          if (touch.current === null) return
          const dx = e.changedTouches[0].clientX - touch.current
          if (Math.abs(dx) > 50) {
            swiped.current = true
            move(dx < 0 ? 1 : -1)
          }
          touch.current = null
        }}
      >
        {active?.image ?? fallback}
      </div>
      <figcaption>
        <svg
          className="heart"
          width="28"
          height="25"
          viewBox="0 0 32 28"
          aria-hidden="true"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          stroke="currentColor"
        >
          <path d="M15 25C10 22-2 12 3 6 6 2 12 6 15 11 20-3 32 1 29 10 27 16 21 21 15 25Z" />
        </svg>
        <span aria-live="polite" aria-atomic="true">
          {active && active.label.length <= 43 ? active.label : 'Из лагерного дневника'}
        </span>
        {slides.length > 1 && (
          <div className="postcard-turn">
            <button type="button" aria-label="Предыдущая фотография" onClick={() => move(-1)}>
              <Arrow back />
            </button>
            <button type="button" aria-label="Следующая фотография" onClick={() => move(1)}>
              <Arrow />
            </button>
          </div>
        )}
      </figcaption>
      <span className="tape" aria-hidden="true" />
    </figure>
  )
}
