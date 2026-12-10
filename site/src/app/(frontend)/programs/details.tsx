import type { Program } from '@/payload-types'
import { Photo } from '../photos/album-list'
function DefaultProgram({ program }: { program: Program }) {
  return (
    <>
      <h1>{program.title}</h1>
      <Photo file={program.cover} size="card" />
      <p>{program.summary}</p>
      {program.legend && <p>{program.legend}</p>}
      {Boolean(program.activities?.length) && (
        <section>
          <h2>Занятия</h2>
          <ul>
            {program.activities?.map((a) => (
              <li key={a.id}>
                <strong>{a.title}</strong>
                <p>{a.description}</p>
                <Photo file={a.image} size="thumbnail" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
const themes = { default: DefaultProgram }
export function ProgramDetails({ program }: { program: Program }) {
  const Theme = themes[program.themeKey] ?? themes.default
  return <Theme program={program} />
}
