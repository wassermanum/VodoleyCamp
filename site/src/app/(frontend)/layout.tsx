import { globalContent } from '@/lib/content/editorial'
import { editorPreview, reader } from '@/lib/content/reader'
import { live, trial, menu, phoneHref, siteURL } from '@/lib/content/site'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Brand, Arrow } from './journal'
import { MainMenu } from './menu'
import './journal-fonts.css'
import './styles.css'
export const metadata = {
  metadataBase: siteURL,
  icons: { icon: '/journal/rays.svg' },
  title: { default: 'Водолей — детский лагерь', template: '%s · Водолей' },
  description: 'Тематические смены, фотографии и памятки для семей.',
  robots: { index: live, follow: live },
}
export const dynamic = 'force-dynamic'
export default async function Layout({ children }: { children: ReactNode }) {
  const contacts = await globalContent('site-settings')
  const review = editorPreview && (await reader()).user
  return (
    <html lang="ru">
      <body data-theme={process.env.SITE_THEME === 'plain' ? 'plain' : 'journal'}>
        <a className="skip" href="#content">
          Перейти к содержанию
        </a>
        <header className="mast">
          <div className="wrap mast-inner">
            <Brand priority />
            <MainMenu links={menu(contacts).map(({ label, path }) => ({ label, path }))} />
            <Link className="nav-cta" href="/sessions#filter">
              Выбрать заезд <Arrow />
            </Link>
          </div>
        </header>
        {editorPreview && (
          <aside className="trial-note">
            {review ? (
              <>
                Черновики и архивные условия. <Link href="/admin">Управление сайтом</Link>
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
        <main id="content" className="wrap" tabIndex={-1}>
          {children}
        </main>
        <footer>
          <div className="wrap foot-inner">
            <Brand />
            <nav aria-label="Меню в подвале">
              {menu(contacts, true).map((item, i) => (
                <Link key={i} href={item.path}>
                  {item.label}
                </Link>
              ))}
            </nav>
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
