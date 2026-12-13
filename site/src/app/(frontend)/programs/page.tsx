import { permanentRedirect } from 'next/navigation'
import { listURL } from '../query'
import { sessionFilters, type CatalogProps } from '../sessions/filters'

export default async function Programs({ searchParams }: CatalogProps) {
  permanentRedirect(listURL('/sessions', sessionFilters(await searchParams)))
}
