import { seasons } from '../lib/content/calendar'

export type Named = { id: number; title: string }
export type Options = {
  years: number[]
  programs: Named[]
  courses: Named[]
  season?: keyof typeof seasons
  session?: number
}
export type Tags = { year: string; season: string; project: string }
export const blank: Tags = { year: '', season: '', project: '' }
export function tagValues({ year, season, project }: Tags) {
  const [type, id] = project.split(':')
  return {
    ...(year && { photoYear: Number(year) }),
    ...(season && { photoSeason: season }),
    ...(project && {
      photoProgram: type === 'program' ? Number(id) : null,
      photoCourse: type === 'course' ? Number(id) : null,
    }),
  }
}

export function PhotoTags({
  options,
  value,
  change,
  mode,
}: {
  options: Options
  value: Tags
  change: (v: Tags) => void
  mode: 'filter' | 'upload' | 'edit'
}) {
  const filter = mode === 'filter'
  const placeholder = mode === 'edit' ? 'Без изменений' : 'Не указан'
  const update = (key: keyof Tags, v: string) => change({ ...value, [key]: v })
  return (
    <div className="photo-fields">
      <label>
        Год съёмки
        {filter ? (
          <select value={value.year} onChange={(e) => update('year', e.target.value)}>
            <option value="">Все годы</option>
            <option value="none">Не указан</option>
            {value.year && value.year !== 'none' && !options.years.includes(Number(value.year)) && (
              <option>{value.year}</option>
            )}
            {options.years.map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
        ) : (
          <input
            type="number"
            min={1900}
            max={9999}
            step={1}
            placeholder={placeholder}
            value={value.year}
            onChange={(e) => update('year', e.target.value)}
          />
        )}
      </label>
      <label>
        Сезон
        <select value={value.season} onChange={(e) => update('season', e.target.value)}>
          <option value="">{filter ? 'Все сезоны' : placeholder}</option>
          {filter && <option value="none">Не указан</option>}
          {Object.entries(seasons).map(([v, name]) => (
            <option key={v} value={v}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Проект
        <select value={value.project} onChange={(e) => update('project', e.target.value)}>
          <option value="">{filter ? 'Все проекты' : placeholder}</option>
          {filter && <option value="none">Без проекта</option>}
          {options.programs.length > 0 && (
            <optgroup label="Программы">
              {options.programs.map(({ id, title }) => (
                <option value={'program:' + id} key={id}>
                  {title}
                </option>
              ))}
            </optgroup>
          )}
          {options.courses.length > 0 && (
            <optgroup label="Городские проекты">
              {options.courses.map(({ id, title }) => (
                <option value={'course:' + id} key={id}>
                  {title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
    </div>
  )
}
