'use client'

import { useEffect, useRef } from 'react'
import useMediaQuery from '@/hooks/useMediaQuery'

export default function Reveal({ children, className = '', delay = '' }) {
  const ref = useRef(null)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reducedMotion) { el.classList.add('visible'); return }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add('visible')
          observer.unobserve(el)
        }
      },
      { threshold: 0.15 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [reducedMotion])

  const delayClass = delay ? ` delay-${delay}` : ''

  return (
    <div ref={ref} className={`reveal${delayClass}${className ? ' ' + className : ''}`}>
      {children}
    </div>
  )
}
