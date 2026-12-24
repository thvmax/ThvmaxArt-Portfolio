"use client";

import Link from 'next/link';
import { useRef, type MouseEvent, type ReactNode } from 'react';
import { gsap } from 'gsap';
import ArrowUpRight from './ArrowUpRight';

interface Props {
  href: string;
  label: string;
  className?: string;
  ghost?: boolean;
  large?: boolean;
  knob?: ReactNode;
  target?: string;
  rel?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Magnetic pill CTA. Uses Next.js `<Link>` for internal routes to preserve
 * prefetching, respects `prefers-reduced-motion`, and eases back cleanly
 * without overshoot bounce.
 */
export default function Pill({
  href,
  label,
  className = '',
  ghost,
  large,
  knob = <ArrowUpRight />,
  target,
  rel,
  onClick,
}: Props) {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const knobRef = useRef<HTMLSpanElement | null>(null);

  const onMove = (e: MouseEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;

    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);

    gsap.to(el, { x: dx * 0.22, y: dy * 0.32, duration: 0.45, ease: 'power3.out' });
    gsap.to(knobRef.current, { x: dx * 0.1, y: dy * 0.14, duration: 0.45, ease: 'power3.out' });
  };

  const onLeave = () => {
    if (window.matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;
    gsap.to([ref.current, knobRef.current], { x: 0, y: 0, duration: 0.55, ease: 'power3.out' });
  };

  const cls = `v2-pill ${ghost ? 'v2-pill--ghost' : ''} ${large ? 'v2-pill--lg' : ''} ${className}`;
  const inner = (
    <>
      <span className="v2-pill-label">
        <span>{label}</span>
        <span aria-hidden="true">{label}</span>
      </span>
      <span ref={knobRef} className="v2-knob" aria-hidden="true">
        {knob}
      </span>
    </>
  );

  if (href.startsWith('/') && !target) {
    return (
      <Link
        ref={ref}
        href={href}
        onClick={onClick}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        data-cursor="hover"
        className={cls}
      >
        {inner}
      </Link>
    );
  }

  return (
    <a
      ref={ref}
      href={href}
      target={target}
      rel={rel}
      onClick={onClick}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      data-cursor="hover"
      className={cls}
    >
      {inner}
    </a>
  );
}
