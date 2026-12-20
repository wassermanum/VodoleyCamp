import type { Page } from '@/payload-types'
import Link from 'next/link'

export function GuideLinks({
  guides,
}: {
  guides: Pick<Page, 'id' | 'section' | 'slug' | 'title'>[]
}) {
  return (
    <ul className="guide-list">
      {guides.map(({ id, section, slug, title }) => (
        <li key={id}>
          <Link href={'/' + section + '/' + slug}>
            {section === 'about' && title === 'О нас' ? 'Подробнее о «Водолее»' : title}
            <span aria-hidden="true">↗</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
