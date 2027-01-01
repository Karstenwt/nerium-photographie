import Lightbox from '@/components/Lightbox'
import previews from '@/data/gallery-previews.json'

export default function Gallery({ images, title }) {
  const photos = images.map(src => {
    const image = previews[src]
    if (!image) throw new Error(`Aperçu manquant pour ${src}. Exécuter npm run gallery:previews.`)
    return {
      src,
      width: image.width,
      height: image.height,
      preview: image.preview,
      previewWidth: image.previewWidth,
      previewHeight: image.previewHeight,
      smallPreview: image.smallPreview,
      smallPreviewWidth: image.smallPreviewWidth,
    }
  })

  return <Lightbox images={photos} title={title} />
}
