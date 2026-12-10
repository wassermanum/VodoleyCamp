import Link from 'next/link'
import type { ReactNode } from 'react'
import './styles.css'
export const metadata = { title: 'Водолей — программы лагеря' }
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <nav aria-label="Основное меню">
          <Link href="/">Лагерь «Водолей»</Link> · <Link href="/programs">Все программы</Link> ·{' '}
          <Link href="/photos">Фотоархив</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
