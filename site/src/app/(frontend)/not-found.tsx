import { PageHead, ArrowLink } from './journal'
export default function NotFound() {
  return (
    <>
      <PageHead
        title="Эта страница потерялась"
        intro="Возможно, запись ещё готовится к публикации. Все доступные заезды собраны в каталоге."
        art="compass"
      />
      <ArrowLink button href="/sessions">
        Перейти к заездам
      </ArrowLink>
    </>
  )
}
