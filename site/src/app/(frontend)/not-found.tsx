import { PageHead, ArrowLink } from './journal'
export default function NotFound() {
  return (
    <>
      <PageHead
        title="Эта страница потерялась"
        intro="Возможно, страница ещё готовится к публикации. Посмотрите, какие проекты доступны сейчас."
        art="compass"
      />
      <ArrowLink button href="/sessions">
        Наши проекты
      </ArrowLink>
    </>
  )
}
