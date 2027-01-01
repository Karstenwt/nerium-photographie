'use client';

import { createContext, useCallback, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';

export const PageTransitionContext = createContext(null);

export default function PageTransition({ children }) {
  const ref = useRef(null);
  const navigationTimer = useRef(null);
  const releaseTimer = useRef(null);
  const exitTimer = useRef(null);
  const router = useRouter();
  const pathname = usePathname();

  const reset = useCallback(() => {
    clearTimeout(navigationTimer.current);
    clearTimeout(releaseTimer.current);
    clearTimeout(exitTimer.current);
    ref.current?.classList.remove('nr-page-transition--in', 'nr-page-transition--out');
  }, []);

  const navigate = useCallback((href, { replace, scroll } = {}) => {
    reset();
    if (typeof href !== 'string') return false;
    const destination = new URL(href, window.location.href);
    if (destination.origin !== window.location.origin ||
        destination.pathname === window.location.pathname ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;

    ref.current?.classList.add('nr-page-transition--in');
    navigationTimer.current = setTimeout(() => {
      if (replace) router.replace(href, { scroll });
      else router.push(href, { scroll });
    }, 500);
    // Release the curtain if a route cannot finish loading.
    releaseTimer.current = setTimeout(reset, 10000);
    return true;
  }, [reset, router]);

  useEffect(() => {
    reset();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.classList.add('nr-page-transition--out');
    exitTimer.current = setTimeout(() => {
      ref.current?.classList.remove('nr-page-transition--out');
    }, 600);
    return reset;
  }, [pathname, reset]);

  useEffect(() => {
    window.addEventListener('popstate', reset);
    return () => {
      window.removeEventListener('popstate', reset);
      reset();
    };
  }, [reset]);

  return (
    <PageTransitionContext.Provider value={navigate}>
      <div ref={ref} className="nr-page-transition" aria-hidden="true" />
      {children}
    </PageTransitionContext.Provider>
  );
}
