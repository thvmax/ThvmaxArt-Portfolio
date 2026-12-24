"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useSmoothScroll } from '@/app/components/SmoothScroll';
import { v2Nav, v2Site, v2Social } from '@/lib/v2content';
import ThemeToggle from './ThemeToggle';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Persistent top navigation + accessible full-screen menu overlay.
 * Route labels stay visible across all pages and viewports — no cryptic
 * numeric collapse — and the menu traps keyboard focus cleanly.
 */
export default function V2Nav() {
  const { stop, start } = useSmoothScroll();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [onInvert, setOnInvert] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const burgerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const rowsRef = useRef<HTMLUListElement | null>(null);
  const restoreFocusRef = useRef(false);

  const isCurrent = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const closeMenu = useCallback((restoreFocus = true) => {
    restoreFocusRef.current = restoreFocus;
    setOpen(false);
  }, []);

  // Route change closes the overlay without pulling focus back to the burger
  useEffect(() => {
    restoreFocusRef.current = false;
    setOpen(false);
  }, [pathname]);

  // Inverted blocks pass under the fixed nav — flip its chrome while one is
  // behind it so white-on-white / black-on-black contrast collapse cannot happen.
  useEffect(() => {
    const blocks = document.querySelectorAll('.v2-invert, .v2-case-result');
    if (!blocks.length) {
      setOnInvert(false);
      return;
    }

    const seen = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) seen.add(entry.target);
          else seen.delete(entry.target);
        });
        setOnInvert(seen.size > 0);
      },
      { rootMargin: '0px 0px -92% 0px' },
    );

    blocks.forEach((b) => io.observe(b));
    return () => {
      io.disconnect();
      setOnInvert(false);
    };
  }, [pathname]);

  // Keep `inert` synced on background content and closed menu dialog
  useEffect(() => {
    const el = menuRef.current;
    const nav = navRef.current;
    const main = document.querySelector('main');
    if (!el) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rows = rowsRef.current?.querySelectorAll('.v2-menu-row') ?? [];
    const aside = el.querySelectorAll('.v2-menu-aside > *, .v2-menu-foot');

    if (open) {
      stop();
      document.body.style.overflow = 'hidden';
      el.removeAttribute('inert');
      el.classList.add('is-open');
      nav?.setAttribute('inert', '');
      main?.setAttribute('inert', '');

      requestAnimationFrame(() => {
        closeRef.current?.focus();
      });

      if (reduced) {
        gsap.set(el, { clipPath: 'circle(150% at 50% 50%)' });
        gsap.set([...rows, ...aside], { opacity: 1, y: 0 });
        return;
      }

      gsap.killTweensOf([el, ...rows, ...aside]);
      gsap.fromTo(
        el,
        { clipPath: 'circle(0% at calc(100% - 2.5rem) 2rem)' },
        { clipPath: 'circle(150% at calc(100% - 2.5rem) 2rem)', duration: 0.65, ease: 'power4.inOut' },
      );
      gsap.fromTo(
        rows,
        { yPercent: 90, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.6, stagger: 0.055, delay: 0.12, ease: 'power4.out' },
      );
      gsap.fromTo(
        aside,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, stagger: 0.05, delay: 0.28, ease: 'power3.out' },
      );
    } else {
      el.setAttribute('inert', '');
      nav?.removeAttribute('inert');
      main?.removeAttribute('inert');

      if (el.classList.contains('is-open')) {
        document.body.style.overflow = '';
        start();

        const finishClose = () => {
          el.classList.remove('is-open');
          if (restoreFocusRef.current) {
            restoreFocusRef.current = false;
            burgerRef.current?.focus();
          }
        };

        if (reduced) {
          finishClose();
        } else {
          gsap.to(el, {
            clipPath: 'circle(0% at calc(100% - 2.5rem) 2rem)',
            duration: 0.45,
            ease: 'power4.inOut',
            onComplete: finishClose,
          });
        }
      }
    }

    return () => {
      nav?.removeAttribute('inert');
      main?.removeAttribute('inert');
      document.body.style.overflow = '';
    };
  }, [open, start, stop]);

  // Escape & Tab focus trap while dialog is open
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
        return;
      }

      if (e.key === 'Tab' && menuRef.current) {
        const focusables = Array.from(
          menuRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((node) => {
          const style = window.getComputedStyle(node);
          return style.display !== 'none' && style.visibility !== 'hidden';
        });
        if (!focusables.length) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !menuRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !menuRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeMenu]);

  return (
    <>
      <nav
        ref={navRef}
        className={`v2-nav ${onInvert ? 'v2-nav--on-invert' : ''}`}
        aria-label="Primary"
      >
        <div className="v2-nav-group">
          <Link className="v2-nav-logo" href="/" data-cursor="hover">
            {v2Site.name}
          </Link>
          <div className="v2-nav-menu">
            {v2Nav.slice(1).map((l) => (
              <Link
                key={l.href}
                className={`v2-nav-link ${isCurrent(l.href) ? 'is-current' : ''}`}
                href={l.href}
                aria-current={isCurrent(l.href) ? 'page' : undefined}
                data-cursor="hover"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="v2-nav-right">
          <ThemeToggle />
          <button
            ref={burgerRef}
            type="button"
            className="v2-burger"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="v2-menu-dialog"
            data-cursor="hover"
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </nav>

      <div
        ref={menuRef}
        id="v2-menu-dialog"
        className="v2-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        aria-hidden={!open}
      >
        <button
          ref={closeRef}
          type="button"
          className="v2-menu-close"
          onClick={() => closeMenu(true)}
          aria-label="Close menu"
          data-cursor="hover"
        >
          ✕
        </button>

        <ul className="v2-menu-list" ref={rowsRef}>
          {v2Nav.map((l, i) => (
            <li className="v2-menu-row" key={l.href}>
              <span className="v2-menu-num" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <Link
                className="v2-menu-link"
                href={l.href}
                aria-current={isCurrent(l.href) ? 'page' : undefined}
                onClick={() => closeMenu(false)}
                data-cursor="hover"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="v2-menu-aside">
          <div>
            <span className="v2-label">ELSEWHERE</span>
            {v2Social.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="hover"
              >
                {s.label}
              </a>
            ))}
          </div>
          <div>
            <a className="v2-menu-mail" href={`mailto:${v2Site.email}`} data-cursor="hover">
              {v2Site.email}
            </a>
            <a href={`tel:${v2Site.phoneHref}`} data-cursor="hover">
              {v2Site.phone}
            </a>
          </div>
        </div>

        <span className="v2-menu-foot">{v2Site.menuFooter}</span>
      </div>
    </>
  );
}
