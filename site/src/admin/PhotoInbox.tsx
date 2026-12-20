import Link from 'next/link'
import { PhotoPicker } from './PhotoPicker'

export function PhotoInbox() {
  return (
    <section className="camp-box">
      <h2>Загрузить фотографии</h2>
      <PhotoPicker />
      <Link href="/admin/photos" className="camp-more">
        Открыть медиатеку
      </Link>
    </section>
  )
}
