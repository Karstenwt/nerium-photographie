'use client';

import { useEffect, useState } from 'react';
import useMediaQuery from '@/hooks/useMediaQuery';

export default function Loader() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    if (!visible) return;
    let seen = false;
    try { seen = sessionStorage.getItem('nr-loaded'); } catch {}
    if (reducedMotion) { setVisible(false); return; }
    if (seen) { setVisible(false); return; }

    let exitTimer;
    const timer = setTimeout(() => {
      setLeaving(true);
      exitTimer = setTimeout(() => {
        setVisible(false);
        try { sessionStorage.setItem('nr-loaded', '1'); } catch {}
      }, 700);
    }, 2400);

    return () => { clearTimeout(timer); clearTimeout(exitTimer); };
  }, [reducedMotion, visible]);

  if (!visible) return null;

  return (
    <div className={`nr-loader ${leaving ? 'nr-loader--out' : ''}`}>
      <div className="nr-loader__logo">Nerium</div>
      <div className="nr-loader__bar" />
      <div className="nr-loader__sub">Photographe de mariage</div>
    </div>
  );
}
