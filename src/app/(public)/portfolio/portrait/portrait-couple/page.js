import Link from '@/components/TransitionLink'
import Image from 'next/image'
import Gallery from '@/components/Gallery'
import MagneticWord from '@/components/MagneticWord'

export const metadata = {
  title: 'Portrait Couple — Nerium Photographie',
  description: 'Séance photo de couple. Des moments complices et naturels captés par Nerium Photographie.',
  alternates: { canonical: 'https://www.nerium-photographie.com/portfolio/portrait/portrait-couple' },
}

const images = [1,2,4,5,6,7,8,11,12,14,15,16,17].map(n =>
  `/assets/images/portfolio/portrait-couple/portrait-couple-${String(n).padStart(2, '0')}.avif`
)

export default function PortraitCouple() {
  return (
    <>
      <div className="gallery-hero">
        <Image
          src="/assets/images/portfolio/portrait-couple/portrait-couple-01.avif"
          alt="Portrait Couple — Nerium Photographie"
          width={1920} height={1080}
          priority
          quality={85}
          sizes="100vw"
        />
      </div>

      <div className="gallery-intro">
        <Link href="/portfolio" className="gallery-back">← Portfolio</Link>
        <p className="gallery-overline">Séance couple</p>
        <h1 className="gallery-title">Portrait Couple</h1>
        <p className="gallery-text">
          Des moments <MagneticWord>complices</MagneticWord> et naturels, captés avec douceur.
        </p>
      </div>

      <div className="gallery-content">
        <Gallery images={images} title="Portrait Couple" />
      </div>
    </>
  )
}
