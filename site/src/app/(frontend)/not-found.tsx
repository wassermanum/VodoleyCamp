import { PageHead, ArrowLink } from './journal'
export default function NotFound() {
  return (
    <>
      <PageHead
        title="Эта страница потерялась"
        intro="Возможно, запись ещё готовится к публикации. Все доступные смены собраны в каталоге."
        art="compass"
      />
      <ArrowLink button href="/programs">
        Перейти к сменам
      </ArrowLink>
    </>
  )
}
