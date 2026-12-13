import { notFound } from 'next/navigation'
import Link from 'next/link'
import { communityDetail } from '@/lib/content/community'
import { sections } from '@/lib/content/site'
import { PageHead } from '../../journal'
import { Photo } from '../../photos/album-list'
import { Guide } from '../../parents/guide'
type Props = { params: Promise<{ section: string; slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { section, slug } = await params
  const d = await communityDetail(section, slug)
  if (d)
    return {
      title: 'name' in d ? d.name : d.title,
      alternates: { canonical: '/' + section + '/' + slug },
    }
}
export default async function Detail({ params }: Props) {
  const { section, slug } = await params
  const doc = await communityDetail(section, slug)
  if (!doc) notFound()
  if ('section' in doc) return <Guide guide={doc} />
  return (
    <>
      <PageHead
        title={'name' in doc ? doc.name : doc.title}
        back={'/' + section}
        backLabel={sections[section as keyof typeof sections]}
        art="twig"
      />
      <article className="reading">
        {'name' in doc ? (
          <>
            <Photo file={doc.portrait} size="card" />
            <p>{doc.bio}</p>
          </>
        ) : (
          <>
            {'publishedAt' in doc && (
              <p>
                <time dateTime={doc.publishedAt}>
                  {new Date(doc.publishedAt).toLocaleDateString('ru-RU', {
                    timeZone: 'Europe/Moscow',
                  })}
                </time>{' '}
                {doc.category && (
                  <Link href={'/news?category=' + encodeURIComponent(doc.category)}>
                    {doc.category}
                  </Link>
                )}
              </p>
            )}
            <p>{doc.body}</p>
            {'groups' in doc && (
              <>
                <h2>{doc.period}</h2>
                <ul>
                  {doc.groups?.map((group) => (
                    <li key={group.id}>
                      {[group.ages, group.schedule, group.location].join(' · ')}
                    </li>
                  ))}
                </ul>
                <p>{doc.fee}</p>
              </>
            )}
            {'program' in doc && doc.program && typeof doc.program === 'object' && (
              <p>
                <Link href={'/programs/' + doc.program.slug}>{doc.program.title}</Link>
              </p>
            )}
            {doc.url ? (
              <a className="action" href={doc.url}>
                {section === 'courses' ? 'Записаться' : 'Подробнее'}
              </a>
            ) : (
              section === 'courses' && <Link href="/contact">Уточнить условия записи</Link>
            )}
          </>
        )}
      </article>
    </>
  )
}
