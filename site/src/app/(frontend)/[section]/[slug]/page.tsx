import { notFound } from 'next/navigation'
import Link from 'next/link'
import { communityDetail } from '@/lib/content/community'
import { sessionLinks } from '@/lib/content/catalog'
import { courseTitle } from '@/lib/content/calendar'
import { newsCategory, sections } from '@/lib/content/site'
import { PageHead } from '../../journal'
import { Photo } from '../../photos/album-list'
import { Guide } from '../../parents/guide'
import { Downloads, Pictures } from '../../attachments'
import { CourseDetails } from '../../sessions/course'
type Props = { params: Promise<{ section: string; slug: string }> }
export async function generateMetadata({ params }: Props) {
  const { section, slug } = await params
  const d = await communityDetail(section, slug)
  if (d)
    return {
      title: 'name' in d ? d.name : section === 'courses' ? courseTitle(d) : d.title,
      alternates: { canonical: '/' + section + '/' + slug },
    }
}
export default async function Detail({ params }: Props) {
  const { section, slug } = await params
  const doc = await communityDetail(section, slug)
  if (!doc) notFound()
  if ('section' in doc) return <Guide guide={doc} />
  if (section === 'courses' && !('name' in doc)) return <CourseDetails course={doc} />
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
            <Photo file={doc.portrait} size="card" expandable />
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
            {program && (
              <p>
                <Link href={session || '/sessions'}>
                  {session ? program.title : 'Наши проекты'}
                </Link>
              </p>
            )}
            {doc.url && (
              <a className="action" href={doc.url}>
                Подробнее
              </a>
            )}
          </>
        )}
      </article>
      <Pictures files={doc.images} />
    </>
  )
}
