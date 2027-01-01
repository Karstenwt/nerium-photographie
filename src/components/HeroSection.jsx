'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from '@/components/TransitionLink';
import MagneticWord from '@/components/MagneticWord';
import useMediaQuery from '@/hooks/useMediaQuery';

const WORDS = ['intemporelles', 'sincères', 'profondes', 'éternelles'];
const WORD_H = 72;

const HERO_PHOTOS = [
  '/assets/images/hero/hero-1920.avif',
  '/assets/images/hero/hero-1280-.avif',
  '/assets/images/hero/hero-768.avif',
];

export default function HeroSection() {
  const trackRef    = useRef(null);
  const mediaRef    = useRef(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  // Morphing photos
  useEffect(() => {
    if (reducedMotion) return;
    const iv = setInterval(() => {
      setSlideIdx(i => (i + 1) % HERO_PHOTOS.length);
    }, 4000);
    return () => clearInterval(iv);
  }, [reducedMotion]);

  // Tambour mot rotatif
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    track.style.transition = 'none';
    track.style.transform = 'translateY(0)';
    if (reducedMotion) return;
    let drumIndex = 0;
    let interval;
    let resetTimer;
    const timer = setTimeout(() => {
      interval = setInterval(() => {
        drumIndex++;
        track.style.transition = 'transform 0.55s cubic-bezier(0.4,0,0.2,1)';
        track.style.transform = `translateY(-${drumIndex * WORD_H}px)`;
        if (drumIndex >= WORDS.length) {
          resetTimer = setTimeout(() => {
            track.style.transition = 'none';
            track.style.transform = 'translateY(0)';
            drumIndex = 0;
          }, 580);
        }
      }, 2800);
    }, 3200);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      clearTimeout(resetTimer);
      track.style.transition = 'none';
      track.style.transform = 'translateY(0)';
    };
  }, [reducedMotion]);

  // Parallaxe au scroll
  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    if (reducedMotion) { media.style.transform = ''; return; }
    const onScroll = () => {
      media.style.transform = `translateY(${window.scrollY * 0.35}px)`;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      media.style.transform = '';
    };
  }, [reducedMotion]);

  return (
    <section className="nr-hero">

      {/* Morphing photos */}
      <div className="nr-hero__media" ref={mediaRef}>
        {HERO_PHOTOS.map((src, i) => (
          <Image
            key={src}
            src={src}
            alt="Photographie de mariage"
            className={`nr-hero__slide ${i === (reducedMotion ? 0 : slideIdx) ? 'nr-hero__slide--active' : ''}`}
            width={1920} height={1080}
            priority={i === 0}
            loading={i === 0 ? 'eager' : 'lazy'}
            quality={80}
            sizes="100vw"
          />
        ))}
      </div>

      {/* Grain animé */}
      <div className="nr-hero__grain" />

      {/* Overlay */}
      <div className="nr-hero__overlay" />

      {/* Lignes décoratives */}
      <div className="nr-hero__line nr-hero__line--left" />
      <div className="nr-hero__line nr-hero__line--right" />

      {/* Contenu */}
      <div className="nr-hero__content">
        <p className="nr-hero__overline">
          Photographe de mariage · Deux-Sèvres · France &amp; International
        </p>

        <h1 className="nr-hero__title">
          <span className="nr-hero__title-line">
            <span className="nr-hero__title-word">Naturelles</span>
          </span>
          <span className="nr-hero__title-line nr-hero__title-line--drum">
            <span className="nr-hero__ampersand">&amp;</span>
            <span className="nr-hero__drum-window">
              <span className="nr-hero__drum-track" ref={trackRef}>
                {WORDS.map(w => (
                  <span key={w} className="nr-hero__drum-word">{w}</span>
                ))}
                <span className="nr-hero__drum-word">{WORDS[0]}</span>
              </span>
            </span>
          </span>
        </h1>

        <div className="nr-hero__divider" />

        <p className="nr-hero__sub">
          Des images qui célèbrent l&apos;<MagneticWord>émotion</MagneticWord> et l&apos;<MagneticWord>authenticité</MagneticWord>
        </p>

        <Link href="/portfolio" className="nr-hero__cta">
          <span className="nr-hero__cta-line" />
          Découvrir le portfolio
        </Link>
      </div>

      {/* Indicateur scroll */}
      <div className="nr-hero__scroll">
        <span>Défiler</span>
        <div className="nr-hero__scroll-bar" />
      </div>

    </section>
  );
}
