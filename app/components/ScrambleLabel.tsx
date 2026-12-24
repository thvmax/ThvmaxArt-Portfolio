"use client";

import { useEffect, useRef } from 'react';

const GLYPHS = '01·/#%ABCDEFGHIJKLMNOPQRSTUVWXYZ';

interface Props {
  children: string;
  as?: 'span' | 'h2' | 'h3';
  className?: string;
  accent?: boolean;
}

/**
 * Mono section label with subtle scroll-in decode.
 * Keeps real, unmodified text in an `.v2-sr-only` span so screen readers and
 * page search never encounter garbled intermediate glyphs.
 */
export default function ScrambleLabel({ children, as = 'span', className = '', accent }: Props) {
  const Tag = as;
  const visualRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = visualRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const target = children;
    let frame = 0;
    let raf = 0;

    const run = () => {
      const total = target.length * 2 + 10;
      const tick = () => {
        const revealed = Math.floor((frame / total) * target.length * 1.6);
        el.textContent = target
          .split('')
          .map((ch, i) => {
            if (ch === ' ' || i < revealed) return ch;
            return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          })
          .join('');
        frame += 1;
        if (frame <= total) {
          raf = requestAnimationFrame(tick);
        } else {
          el.textContent = target;
        }
      };
      tick();
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            run();
            io.unobserve(el);
          }
        });
      },
      { threshold: 0.6 },
    );

    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = target;
    };
  }, [children]);

  return (
    <Tag className={`v2-label ${accent ? 'v2-label--accent' : ''} ${className}`}>
      <span className="v2-sr-only">{children}</span>
      <span ref={visualRef} aria-hidden="true">
        {children}
      </span>
    </Tag>
  );
}
