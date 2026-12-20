import Image from 'next/image'
import Link from 'next/link'

export function CampLogo() {
  return (
    <Image
      alt="Водолей"
      src="/journal/vodoleycamp.png"
      width={2051}
      height={767}
      style={{ width: 'min(16rem, 90%)', height: 'auto' }}
      unoptimized
      priority
    />
  )
}
export function CampIcon() {
  return <Image alt="Водолей" src="/journal/rays.svg" width={24} height={24} unoptimized />
}
export function DeskLink() {
  return (
    <>
      <Link href="/admin" className="camp-desk-link">
        Рабочий стол
      </Link>
      <LibraryLink />
    </>
  )
}
export function LibraryLink() {
  return (
    <Link href="/admin/photos" className="camp-desk-link">
      Фотографии по проектам
    </Link>
  )
}
