import { theme } from '@/themes/programs'
import type { Program } from '@/payload-types'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { Art } from '../journal'
import { ProgramImage } from '../lists'
import { Photo } from '../photos/album-list'
import { Pictures } from '../attachments'
export function ProgramDetails({ program, datesLabel }: { program: Program; datesLabel?: string }) {
  const style = theme(program.themeKey)
  return (
    <>
      <div className="crumb">
        <Link href="/programs">← Все смены</Link>
      </div>
      <header className={'feature ' + style.variant}>
        <div>
          <p className="eyebrow">{program.eyebrow || 'Программа лагеря'}</p>
          <h1>{program.title}</h1>
          <p>{program.summary}</p>
          {datesLabel && (
            <a className="feature-link" href="#dates">
              {datesLabel} <span aria-hidden="true">↓</span>
            </a>
          )}
        </div>
        <div className="feature-image">
          <ProgramImage program={program} priority />
          <Art name={style.icon} className="feature-spot" />
        </div>
      </header>
      <ProgramContent program={program} />
    </>
  )
}
export function ProgramContent({ program, storyArt }: { program: Program; storyArt?: ReactNode }) {
  const style = theme(program.themeKey)
  return (
    <>
      {program.legend && (
        <section className="story">
          {storyArt ?? <Art name={style.accent} />}
          <div>
            <h2>{program.legendTitle || 'О программе'}</h2>
            <p>{program.legend}</p>
          </div>
        </section>
      )}
      <Pictures files={program.images} />
      {Boolean(program.activities?.length) && (
        <section className="journal-section">
          <h2>Чем займёмся</h2>
          <div className="activities">
            {program.activities?.map((a, i) => (
              <div key={a.id}>
                <Art name={[style.accent, style.icon, 'paddles'][i % 3]} />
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
