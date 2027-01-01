'use client';

import { useEffect, useRef } from 'react';
import useMediaQuery from '@/hooks/useMediaQuery';

export default function CustomCursor() {
  const cursorRef = useRef(null);
  const ringRef = useRef(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const enabled = canHover && !reducedMotion;

  useEffect(() => {
    if (!enabled) return;
    const cursor = cursorRef.current;
    const ring = ringRef.current;
    if (!cursor || !ring) return;
    const previousCursor = document.body.style.cursor;
    document.body.style.cursor = 'none';
    let frame = null;
    let mx = 200, my = 200, rx = 200, ry = 200;
    let lastPx = -999, lastPy = -999;
    const particles = new Map();

    const lerpRing = () => {
      rx += (mx - rx) * 0.1;
      ry += (my - ry) * 0.1;
      ring.style.left = rx + 'px';
      ring.style.top = ry + 'px';
      frame = Math.hypot(mx - rx, my - ry) > 0.1
        ? requestAnimationFrame(lerpRing) : null;
    };

    const onMove = event => {
      mx = event.clientX;
      my = event.clientY;
      cursor.style.left = mx + 'px';
      cursor.style.top = my + 'px';
      if (frame === null) frame = requestAnimationFrame(lerpRing);
      const hover = Boolean(event.target.closest?.('a, button, [data-cursor]'));
      cursor.classList.toggle('nr-cursor--hover', hover);
      ring.classList.toggle('nr-cursor-ring--hover', hover);
      if (Math.hypot(mx - lastPx, my - lastPy) < 22) return;
      lastPx = mx;
      lastPy = my;
      const particle = document.createElement('div');
      particle.className = 'nr-particle';
      particle.setAttribute('aria-hidden', 'true');
      const size = Math.random() * 4 + 2;
      particle.style.cssText = `width:${size}px;height:${size}px;left:${mx}px;top:${my}px;`;
      document.body.appendChild(particle);
      let opacity = 0.75;
      const interval = setInterval(() => {
        opacity -= 0.05;
        particle.style.opacity = opacity;
        particle.style.top = (parseFloat(particle.style.top) - 0.8) + 'px';
        if (opacity <= 0) {
          clearInterval(interval);
          particle.remove();
          particles.delete(particle);
        }
      }, 20);
      particles.set(particle, interval);
    };

    document.addEventListener('mousemove', onMove);
    return () => {
      document.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(frame);
      for (const [particle, interval] of particles) {
        clearInterval(interval);
        particle.remove();
      }
      particles.clear();
      document.body.style.cursor = previousCursor;
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <div ref={cursorRef} className="nr-cursor" aria-hidden="true" />
      <div ref={ringRef} className="nr-cursor-ring" aria-hidden="true" />
    </>
  );
}
