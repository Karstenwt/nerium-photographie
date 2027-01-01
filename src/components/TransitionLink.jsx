'use client';

import Link from 'next/link';
import { useContext } from 'react';
import { PageTransitionContext } from '@/components/PageTransition';

export default function TransitionLink({ href, as, replace, scroll, onNavigate, ...props }) {
  const navigate = useContext(PageTransitionContext);

  return (
    <Link
      {...props}
      href={href}
      as={as}
      replace={replace}
      scroll={scroll}
      onNavigate={event => {
        let cancelled = false;
        onNavigate?.({ preventDefault: () => { cancelled = true; } });
        if (cancelled || navigate?.(as || href, { replace, scroll })) event.preventDefault();
      }}
    />
  );
}
