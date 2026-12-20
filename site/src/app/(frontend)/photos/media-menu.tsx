import Link from 'next/link'

export function MediaMenu({ current }: { current: 'photos' | 'videos' }) {
  return (
    <nav className="media-menu" aria-label="Фото и видео">
      <Link href="/photos" aria-current={current === 'photos' ? 'page' : undefined}>
        Фотоальбомы
      </Link>
      <Link href="/videos" aria-current={current === 'videos' ? 'page' : undefined}>
        Видео
      </Link>
    </nav>
  )
}
