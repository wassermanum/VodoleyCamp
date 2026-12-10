import { globalContent } from '@/lib/content/editorial'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Brand } from './journal'
import './journal-fonts.css'
import './styles.css'
export const metadata = {
  icons: { icon: '/journal/icon.png' },
  title: 'Водолей — детский лагерь',
  description: 'Тематические смены, фотографии и памятки для семей.',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'
export default async function Layout({ children }: { children: ReactNode }) {
  const contacts = await globalContent('site-settings')
  return (
    <html lang="ru">
      <body>
        <a className="skip" href="#content">
          Перейти к содержанию
        </a>
        <header className="mast">
          <div className="wrap mast-inner">
            <Brand />
            <nav aria-label="Основное меню">
              <Link href="/programs">Смены</Link>
              <Link href="/photos">Фотодневник</Link>
              <Link href="/parents">Родителям</Link>
            </nav>
            <Link className="nav-cta" href="/programs">
              Выбрать смену <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>
        <main id="content" className="wrap">
          {children}
        </main>
        <footer>
          <div className="wrap foot-inner">
            <Brand />
            <nav aria-label="Меню в подвале">
              <Link href="/programs">Смены</Link>
              <Link href="/photos">Фотодневник</Link>
              <Link href="/parents">Памятки</Link>
            </nav>
            <small>Пробная версия · фотографии из фотостока</small>
            {contacts.email || contacts.phone || contacts.links?.length ? (
              <address>
                {contacts.phone}{' '}
                {contacts.email && <a href={'mailto:' + contacts.email}>{contacts.email}</a>}
                {contacts.links?.map((l) => (
                  <a key={l.id} href={l.url}>
                    {l.label}
                  </a>
                ))}
              </address>
            ) : null}
          </div>
        </footer>
      </body>
    </html>
  )
}
