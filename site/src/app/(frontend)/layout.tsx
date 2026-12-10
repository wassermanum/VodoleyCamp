import { globalContent } from '@/lib/content/editorial'
import Link from 'next/link'
import type { ReactNode } from 'react'
import './styles.css'
export const metadata = { title: 'Водолей — программы лагеря' }
export const dynamic = 'force-dynamic'
export default async function Layout({ children }: { children: ReactNode }) {
  const contacts = await globalContent('site-settings')
  return (
    <html lang="ru">
      <body>
        <nav aria-label="Основное меню">
          <Link href="/">Лагерь «Водолей»</Link> · <Link href="/programs">Все программы</Link> ·{' '}
          <Link href="/photos">Фотоархив</Link> · <Link href="/parents">Родителям</Link>
        </nav>
        <main>{children}</main>
        {contacts.email || contacts.phone || contacts.links?.length ? (
          <footer>
            <h2>Контакты</h2>
            {contacts.phone && <p>{contacts.phone}</p>}
            {contacts.email && <a href={'mailto:' + contacts.email}>{contacts.email}</a>}
            {contacts.links?.map((link) => (
              <p key={link.id}>
                <a href={link.url}>{link.label}</a>
              </p>
            ))}
          </footer>
        ) : null}
      </body>
    </html>
  )
}
