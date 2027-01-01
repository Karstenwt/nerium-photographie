'use client';

import { useEffect, useRef, useState } from 'react';
import Link from '@/components/TransitionLink';
import Image from 'next/image';

const NAV_LINKS = [
  { label: 'Accueil',    href: '/',          img: '/assets/images/hero/hero-768.avif'       },
  { label: 'Portfolio',  href: '/portfolio',  img: '/assets/images/portfolio/sophie-et-antonin/sophie-et-antonin-01.avif' },
  { label: 'Mariages',   href: '/mariage',    img: '/assets/images/hero/hero-1280-.avif'     },
  { label: 'À propos',   href: '/a-propos',   img: '/assets/images/editorial/editorial-1-600.avif' },
  { label: 'Contact',    href: '/contact',    img: '/assets/images/editorial/editorial-2-600.avif' },
];

export default function Nav() {
  const [scrolled,     setScrolled]     = useState(false);
  const [menuOpen,     setMenuOpen]     = useState(false);
  const [hoveredLink,  setHoveredLink]  = useState(null);
  const menuRef = useRef(null);
  const burgerRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const menu = menuRef.current;
    const burger = burgerRef.current;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    if (!menu.open) menu.showModal();
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    menu.querySelector('button')?.focus();
    return () => {
      if (menu.open) menu.close();
      root.style.overflow = previousRootOverflow;
      document.body.style.overflow = previousBodyOverflow;
      if (burger?.isConnected && burger.getClientRects().length) burger.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    const onChange = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener('change', onChange);
    return () => desktop.removeEventListener('change', onChange);
  }, []);

  return (
    <>
      <nav className={`nr-nav ${scrolled ? 'nr-nav--scrolled' : ''}`}>
        <Link href="/" className="nr-nav__logo">Nerium</Link>

        <ul className="nr-nav__links">
          {NAV_LINKS.map(link => (
            <li key={link.href} className="nr-nav__item"
              onMouseEnter={() => setHoveredLink(link.href)}
              onMouseLeave={() => setHoveredLink(null)}
            >
              <Link href={link.href} className="nr-nav__link">{link.label}</Link>

              <div className={`nr-nav__img-reveal ${hoveredLink === link.href ? 'nr-nav__img-reveal--show' : ''}`}>
                <Image src={link.img} alt={link.label} width={160} height={100} quality={70} />
              </div>
            </li>
          ))}
        </ul>

        <button
          ref={burgerRef}
          type="button"
          className={`nr-nav__burger ${menuOpen ? 'nr-nav__burger--open' : ''}`}
          onClick={() => setMenuOpen(v => !v)}
          aria-label="Ouvrir le menu"
          aria-expanded={menuOpen}
          aria-controls="navigation-mobile"
          aria-haspopup="dialog"
        >
          <span /><span /><span />
        </button>
      </nav>

      <dialog
        ref={menuRef}
        id="navigation-mobile"
        className={`nr-menu ${menuOpen ? 'nr-menu--open' : ''}`}
        aria-label="Menu de navigation"
        onCancel={event => { event.preventDefault(); setMenuOpen(false); }}
        onClose={() => { if (!menuRef.current?.open) setMenuOpen(false); }}
        onKeyDown={event => {
          if (event.key !== 'Tab') return;
          const controls = [...event.currentTarget.querySelectorAll('button, a[href]')];
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault(); last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault(); first?.focus();
          }
        }}
      >
        <button type="button" className="nr-menu__close" onClick={() => setMenuOpen(false)}>✕ Fermer</button>

        <nav className="nr-menu__links" aria-label="Navigation principale mobile">
          {NAV_LINKS.map((link, i) => (
            <Link
              key={link.href}
              href={link.href}
              className="nr-menu__link"
              style={{ transitionDelay: menuOpen ? `${0.08 + i * 0.08}s` : '0s' }}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <p className="nr-menu__sub">Nerium Photographie · Deux-Sèvres · France &amp; International</p>
      </dialog>
    </>
  );
}
