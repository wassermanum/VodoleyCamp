import type { Program } from '@/payload-types'
import Link from 'next/link'
import { Art } from '../journal'
import { ProgramImage } from '../lists'
import { Photo } from '../photos/album-list'
export function ProgramDetails({
  program,
  showDates = false,
}: {
  program: Program
  showDates?: boolean
}) {
  const magic = program.themeKey === 'wizard-school'
  const cinema = program.themeKey === 'cinema'
  return (
    <>
      <div className="crumb">
        <Link href="/programs">← Все смены</Link>
      </div>
      <header className={'feature ' + (magic ? 'magic' : cinema ? 'cinema' : 'outdoors')}>
        <div>
          <p className="eyebrow">
            {magic ? 'Школа волшебства' : cinema ? 'Киномастерская' : 'Полевая экспедиция'}
          </p>
          <h1>{program.title}</h1>
          <p>{program.summary}</p>
          {showDates && (
            <a className="feature-link" href="#dates">
              К датам заездов ↓
            </a>
          )}
        </div>
        <div className="feature-image">
          <ProgramImage program={program} />
          <Art name={magic ? 'snitch' : 'compass'} className="feature-spot" />
        </div>
      </header>
      {program.legend && (
        <section className="story">
          <Art name={magic ? 'envelope' : 'twig'} />
          <div>
            <h2>
              {magic ? 'Письмо из Хогвартса' : cinema ? 'До первого дубля' : 'Запись в дневнике'}
            </h2>
            <p>{program.legend}</p>
          </div>
        </section>
      )}
      {Boolean(program.activities?.length) && (
        <section className="journal-section">
          <h2>Чем займёмся</h2>
          <div className="activities">
            {program.activities?.map((a, i) => (
              <div key={a.id}>
                <Art
                  name={
                    (magic ? ['hat', 'snitch', 'envelope'] : ['compass', 'paddles', 'twig'])[i % 3]
                  }
                />
                <h3>{a.title}</h3>
                <p>{a.description}</p>
                <Photo file={a.image} size="thumbnail" />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
