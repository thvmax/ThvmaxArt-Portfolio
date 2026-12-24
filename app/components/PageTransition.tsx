"use client";

import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Lightweight route transition wrapper.
 * Lets Next.js `<Link>` navigate natively with zero click-interception or
 * full-DOM cloning, applying only a brief compositor-only opacity fade when
 * the route swaps (instant under `prefers-reduced-motion: reduce`).
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prevPath = useRef(pathname);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;

    const el = wrapRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    el.classList.remove('v2-route-enter');
    // Force a single clean restart of the lightweight 220ms opacity keyframe
    requestAnimationFrame(() => {
      el.classList.add('v2-route-enter');
    });
  }, [pathname]);

  return (
    <div ref={wrapRef} className="v2-route-shell">
      {children}
    </div>
  );
}
