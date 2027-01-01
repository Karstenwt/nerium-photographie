import Link from '@/components/TransitionLink'
import Image from 'next/image'
import Gallery from '@/components/Gallery'
import MagneticWord from '@/components/MagneticWord'

export const metadata = {
  title: 'Sophie & Antonin — Reportage de mariage',
  description: 'Reportage de mariage de Sophie & Antonin dans les Deux-Sèvres. Un mariage intime et lumineux, capté avec discrétion et douceur par Nerium Photographie.',
  alternates: { canonical: 'https://www.nerium-photographie.com/portfolio/mariage/sophie-et-antonin' },
}

const images = Array.from({ length: 43 }, (_, i) =>
  `/assets/images/portfolio/sophie-et-antonin/sophie-et-antonin-${String(i + 1).padStart(2, '0')}.avif`
)

export default function SophieEtAntonin() {
  return (
    <>
      <div className="gallery-hero">
        <Image
          src="/assets/images/portfolio/sophie-et-antonin/sophie-et-antonin-01.avif"
          alt="Sophie & Antonin — Reportage de mariage"
          width={1920} height={1080}
          priority
          quality={85}
          sizes="100vw"
        />
      </div>

      <div className="gallery-intro">
        <Link href="/portfolio" className="gallery-back">← Portfolio</Link>
        <p className="gallery-overline">Reportage de mariage</p>
        <h1 className="gallery-title">Sophie & Antonin</h1>
        <p className="gallery-text">
          Un <MagneticWord>mariage</MagneticWord> intime et lumineux, dans les Deux-Sèvres.
          Des <MagneticWord>instants</MagneticWord> vrais, captés avec discrétion et douceur.
        </p>
      </div>

      <div className="gallery-content">
        <Gallery images={images} title="Sophie & Antonin" />
      </div>
    </>
  )
}
