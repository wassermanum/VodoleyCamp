import { globalContent } from '@/lib/content/editorial'
import { editorPreview, reader } from '@/lib/content/reader'
import { live, trial, menu, phoneHref, siteURL } from '@/lib/content/site'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Brand } from './journal'
import './journal-fonts.css'
import './styles.css'
export const metadata = {
  metadataBase: siteURL,
  icons: { icon: '/journal/icon.png' },
  title: { default: 'Водолей — детский лагерь', template: '%s · Водолей' },
  description: 'Тематические смены, фотографии и памятки для семей.',
  robots: { index: live, follow: live },
}
export const dynamic = 'force-dynamic'
export default async function Layout({ children }: { children: ReactNode }) {
  const contacts = await globalContent('site-settings')
  const review = editorPreview && (await reader()).user
  function navigation(footer = false) {
    return (
      <nav aria-label={footer ? 'Меню в подвале' : 'Основное меню'}>
        {menu(contacts, footer).map((item, i) => (
          <Link key={i} href={item.path}>
            {item.label}
          </Link>
        ))}
      </nav>
    )
  }
  return (
    <html lang="ru">
      <body data-theme={process.env.SITE_THEME === 'plain' ? 'plain' : 'journal'}>
        <a className="skip" href="#content">
          Перейти к содержанию
        </a>
        {editorPreview && (
          <aside className="trial-note">
            {review ? (
              <>
                Предпросмотр для редактора. Черновики и архивные условия.{' '}
                <Link href="/admin">Управление сайтом</Link>
              </>
            ) : (
              <>
                <Link href="/admin/login">Войти в редакцию</Link> для просмотра черновиков
              </>
            )}
          </aside>
        )}
        {trial && (
          <aside className="trial-note">
            Пробная версия. Примерные даты и стоковые фотографии.
          </aside>
        )}
        <header className="mast">
          <div className="wrap mast-inner">
            <Brand />
            {navigation()}
            <Link className="nav-cta" href="/programs#filter">
              Выбрать смену <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>
        <main id="content" className="wrap" tabIndex={-1}>
          {children}
        </main>
        <footer>
          <div className="wrap foot-inner">
            <Brand />
            {navigation(true)}
            <address>
              {contacts.phone && <a href={phoneHref(contacts.phone)}>{contacts.phone}</a>}{' '}
              {contacts.email && <a href={'mailto:' + contacts.email}>{contacts.email}</a>}
              {contacts.links?.map((l) => (
                <a key={l.id} href={l.url}>
                  {l.label}
                </a>
              ))}
            </address>
          </div>
        </footer>
      </body>
    </html>
  )
}
