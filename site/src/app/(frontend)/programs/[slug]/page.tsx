import { notFound, redirect } from 'next/navigation'
import { getProgram, sessionLinks } from '@/lib/content/catalog'

export const dynamic = 'force-dynamic'

export default async function ProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const program = await getProgram((await params).slug)
  if (!program) notFound()
  const links = await sessionLinks([program.id])
  // A future session can replace the current destination, so this redirect is temporary.
  redirect(links.get(program.id) ?? '/sessions')
}
