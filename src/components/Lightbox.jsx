'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'

const THUMBNAIL_SIZES = '(max-width: 640px) calc(100vw - 40px), (max-width: 860px) calc(50vw - 34px), (max-width: 1200px) calc(33.333vw - 32px), 368px'

export default function Lightbox({ images, title = 'Galerie' }) {
  const [current, setCurrent] = useState(null)
  const dialogRef = useRef(null)
  const triggerRef = useRef(null)
  const isOpen = current !== null
  const selected = isOpen ? images[current] : null

  const close = useCallback(() => setCurrent(null), [])
  const prev = () => setCurrent(index => index === null ? null : (index + images.length - 1) % images.length)
  const next = () => setCurrent(index => index === null ? null : (index + 1) % images.length)

  useEffect(() => {
    if (!isOpen) return
    const dialog = dialogRef.current
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    if (!dialog.open) dialog.showModal()
    root.style.overflow = 'hidden'
    dialog.querySelector('.lightbox-close')?.focus()

    return () => {
      if (dialog.open) dialog.close()
      root.style.overflow = previousOverflow
      if (triggerRef.current?.isConnected) triggerRef.current.focus({ preventScroll: true })
    }
  }, [isOpen])

  return (
    <>
      {images.map((image, index) => (
        <div key={image.src} className="gallery-item">
          <button
            type="button"
            className="gallery-item__button"
            aria-label={`Agrandir la photo ${index + 1} — ${title}`}
            aria-haspopup="dialog"
            onClick={event => {
              triggerRef.current = event.currentTarget
              setCurrent(index)
            }}
          >
            <picture>
              <source
                type="image/webp"
                srcSet={image.smallPreviewWidth < image.previewWidth
                  ? `${image.smallPreview} ${image.smallPreviewWidth}w, ${image.preview} ${image.previewWidth}w`
                  : `${image.preview} ${image.previewWidth}w`}
                sizes={THUMBNAIL_SIZES}
              />
              <Image
                src={image.preview}
                alt=""
                width={image.previewWidth}
                height={image.previewHeight}
                unoptimized
                loading="lazy"
                decoding="async"
              />
            </picture>
          </button>
        </div>
      ))}

      <dialog
        ref={dialogRef}
        className="lightbox"
        aria-label={`Photos — ${title}`}
        aria-modal="true"
        onCancel={event => { event.preventDefault(); close() }}
        onClose={() => { if (!dialogRef.current?.open) close() }}
        onClick={event => { if (event.target === event.currentTarget) close() }}
        onKeyDown={event => {
          if (event.key === 'Tab') {
            const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')]
            const first = buttons[0]
            const last = buttons[buttons.length - 1]
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last?.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first?.focus()
            }
          }
          if (event.key === 'ArrowLeft') { event.preventDefault(); prev() }
          if (event.key === 'ArrowRight') { event.preventDefault(); next() }
        }}
      >
        {selected && (
          <>
            <button type="button" className="lightbox-close" aria-label="Fermer la photo" onClick={close}>×</button>
            <button type="button" className="lightbox-prev" aria-label="Photo précédente" disabled={images.length < 2} onClick={prev}>‹</button>
            <div className="lightbox-content">
              <Image
                key={selected.src}
                className="lightbox-image"
                src={selected.src}
                width={selected.width}
                height={selected.height}
                alt={`Photo ${current + 1} sur ${images.length} — ${title}`}
                unoptimized
                loading="eager"
                decoding="async"
              />
            </div>
            <button type="button" className="lightbox-next" aria-label="Photo suivante" disabled={images.length < 2} onClick={next}>›</button>
            <p className="lightbox-counter" role="status" aria-live="polite" aria-atomic="true">{current + 1} / {images.length}</p>
          </>
        )}
      </dialog>
    </>
  )
}
