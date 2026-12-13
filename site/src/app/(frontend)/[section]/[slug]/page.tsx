import { notFound } from 'next/navigation'
import Link from 'next/link'
import { communityDetail } from '@/lib/content/community'
import { sessionLinks } from '@/lib/content/catalog'
import { newsCategory, sections } from '@/lib/content/site'
import { PageHead } from '../../journal'
import { Photo } from '../../photos/album-list'
import { Guide } from '../../parents/guide'
import { Downloads, Pictures } from '../../attachments'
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
  const program = 'program' in doc && typeof doc.program === 'object' ? doc.program : null
  const session = program && (await sessionLinks([program.id])).get(program.id)
  return (
    <>
      <PageHead
        title={'name' in doc ? doc.name : doc.title}
        back={'/' + section}
        backLabel={sections[section as keyof typeof sections]}
        art="twig"
      />
      <article className={'name' in doc ? 'reading profile' : 'reading'}>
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
                    {newsCategory(doc.category)}
                  </Link>
                )}
              </p>
            )}
            {doc.body && (
              <p>
                {doc.body.replace(/^([^\n]+)\n\n/, (match, line: string) =>
                  line.trim().toLocaleLowerCase('ru') === doc.title.trim().toLocaleLowerCase('ru')
                    ? ''
                    : match,
                )}
              </p>
            )}
            {'documents' in doc && <Downloads documents={doc.documents} />}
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
            {program && (
              <p>
                <Link href={session || '/sessions'}>{session ? program.title : 'Все заезды'}</Link>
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
      <Pictures files={doc.images} />
    </>
  )
}
