import Image from 'next/image'
import Link from 'next/link'
import { seasons } from '@/lib/content/calendar'
import type { Session } from '@/payload-types'
import { Arrow } from '../journal'

export type Theme = keyof typeof seasons

export function seasonalTheme(value: Session['sessionTheme']): Theme | null {
  if (!value || value === 'neutral' || !Object.hasOwn(seasons, value)) return null
  return value
}

const artSizes = {
  scene: [1280, 604],
  air: [320, 252],
  friend: [320, 252],
  sprig: [320, 252],
  canopy: [320, 252],
  token: [112, 112],
  pack: [212, 210],
  peek: [220, 212],
  map: [216, 176],
  camera: [196, 164],
  cabin: [360, 308],
  pair: [286, 220],
  gift: [236, 206],
  letter: [222, 178],
  breeze: [192, 160],
  lamp: [232, 228],
  pillow: [120, 112],
  mug: [120, 112],
  grove: [120, 112],
  bird: [172, 142],
} as const

export function SeasonArt({ theme, part }: { theme?: Theme | null; part: keyof typeof artSizes }) {
  if (!theme) return null
  const [width, height] = artSizes[part]
  return (
    <Image
      className={'season-art season-' + part}
      src={`/journal/seasons/${theme}/${part}.webp`}
      width={width}
      height={height}
      alt=""
      aria-hidden="true"
      preload={part === 'scene'}
      unoptimized
    />
  )
}

// A trail joins a heading to its illustration. Both ends can shrink with the text.
export function Trail() {
  return (
    <svg
      className="season-trail"
      aria-hidden="true"
      viewBox="0 0 360 56"
      preserveAspectRatio="none"
      fill="none"
    >
      <path
        d="M2 32C54 4 95 50 146 35S198 -2 179 6C156 16 188 59 241 44S311 9 358 32"
        stroke="currentColor"
        strokeDasharray="4 7"
        strokeLinecap="round"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

const icons = {
  date: 'M6 3v4m12-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1',
  age: 'M2 20v-1a6 6 0 0 1 12 0v1M8 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7Zm8 3a3 3 0 1 1 0 6m1 2q5 0 5 5',
  cost: 'M4 5h16v15H5q-2 0-2-2V6q0-2 2-2l12-2M21 10h-5a2.5 2.5 0 0 0 0 5h5ZM16.5 12.5h.1',
  place: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  bus: 'M4 16V6q0-3 3-3h10q3 0 3 3v10q0 3-3 3H7q-3 0-3-3ZM4 7h16M4 13h16M8 16h.1m7.9 0h.1M7 19v2m10-2v2',
}

export function FactIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}

const dates = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export function SeasonHeader({
  theme,
  session,
  title,
  status,
}: {
  theme: Theme
  session: Session
  title: string
  status: string
}) {
  const { startDay, endDay, season } = session
  return (
    <header className="season-head">
      <Link className="back" href="/sessions">
        <Arrow back /> Все заезды
      </Link>
      <div className="season-title">
        {season && (
          <p className="eyebrow">
            {seasons[season]} {startDay.slice(0, 4)}
          </p>
        )}
        <h1>{title}</h1>
        <div className="season-date">
          <span>
            <FactIcon name="date" />
            {dates.formatRange(new Date(startDay), new Date(endDay))}
          </span>
          <span>{status}</span>
        </div>
      </div>
      <div className="season-landscape" aria-hidden="true">
        <SeasonArt theme={theme} part="scene" />
        <SeasonArt theme={theme} part="air" />
      </div>
    </header>
  )
}
