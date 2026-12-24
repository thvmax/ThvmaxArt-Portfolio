"use client";

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { plate, projectMeta, v2Work, type V2Project } from '@/lib/v2content';
import Reveal from './Reveal';
import ArrowUpRight from './ArrowUpRight';

/** The wide frame a project opens on, else its cover. */
const previewArt = (p: V2Project) => p.hero?.src ?? p.cover;

/**
 * SELECTED WORK — project index rows.
 * - Desktop fine pointers: floating preview plate rides the pointer, clamped
 *   within viewport bounds so it never clips off the right/bottom edge.
 * - Mobile / touch / keyboard: zero hidden preview images mounted, and
 *   category + year stack cleanly below the title instead of disappearing.
 */
export default function WorkIndex({ limit }: { limit?: number }) {
  const [hovered, setHovered] = useState<V2Project | null>(null);
  const [canPreview, setCanPreview] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const shown = limit ? v2Work.slice(0, limit) : v2Work;
  const hoveredIndex = hovered ? shown.findIndex((p) => p.slug === hovered.slug) : -1;

  useEffect(() => {
    const check = () => {
      const fine = window.matchMedia('(pointer: fine)').matches;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setCanPreview(fine && !reduced && window.innerWidth >= 901);
    };
    check();
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    window.addEventListener('resize', check);
    mq.addEventListener('change', check);
    return () => {
      window.removeEventListener('resize', check);
      mq.removeEventListener('change', check);
    };
  }, []);

  useEffect(() => {
    const el = previewRef.current;
    if (!el || !canPreview) return;

    const x = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
    const y = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
    const rot = gsap.quickTo(el, 'rotation', { duration: 0.7, ease: 'power3.out' });

    let last = 0;
    let settle = 0;

    const onMove = (e: PointerEvent) => {
      const w = el.offsetWidth || 380;
      const h = el.offsetHeight || 264;
      const margin = 16;
      const targetX = gsap.utils.clamp(margin, window.innerWidth - w - margin, e.clientX + 28);
      const targetY = gsap.utils.clamp(margin, window.innerHeight - h - margin, e.clientY - 40);
      x(targetX);
      y(targetY);

      const dx = e.clientX - last;
      last = e.clientX;
      rot(gsap.utils.clamp(-7, 7, dx * 0.3));
      window.clearTimeout(settle);
      settle = window.setTimeout(() => rot(0), 90);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.clearTimeout(settle);
    };
  }, [canPreview]);

  useEffect(() => {
    const el = previewRef.current;
    if (!el || !canPreview) return;

    gsap.to(el, {
      opacity: hovered ? 1 : 0,
      scale: hovered ? 1 : 0.92,
      duration: 0.35,
      ease: 'power3.out',
    });
  }, [hovered, canPreview]);

  return (
    <>
      <Reveal className="v2-list">
        {shown.map((p, i) => (
          <Link
            key={p.slug}
            href={`/work/${p.slug}`}
            className="v2-row"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHovered(p);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setHovered((cur) => (cur?.slug === p.slug ? null : cur));
              }
            }}
            data-cursor="hover"
          >
            <span className="v2-row-num">{String(i + 1).padStart(2, '0')}</span>
            <span className="v2-row-main">
              <span className="v2-row-name">{p.name}</span>
              <span className="v2-row-sub">{projectMeta(p)}</span>
            </span>
            <span className="v2-row-meta">{p.cat}</span>
            <span className="v2-row-year">{p.year || '—'}</span>
            <span className="v2-row-arrow" aria-hidden="true">
              <ArrowUpRight />
            </span>
          </Link>
        ))}
      </Reveal>

      {canPreview && (
        <div
          ref={previewRef}
          className="v2-preview"
          aria-hidden="true"
          style={{ background: plate(hovered?.accent ?? 'rgb(217, 199, 33)') }}
        >
          {shown.map((p) => {
            const src = previewArt(p);
            return src ? (
              <Image
                key={p.slug}
                className={`v2-preview-art${hovered?.slug === p.slug ? ' is-on' : ''}`}
                src={src}
                alt=""
                fill
                sizes="460px"
              />
            ) : null;
          })}
          <span className="v2-preview-grain" />
          <span className="v2-preview-count">
            {String(Math.max(hoveredIndex, 0) + 1).padStart(2, '0')} / {String(shown.length).padStart(2, '0')}
          </span>
          <span className="v2-preview-title">
            {(hovered?.nameLines ?? ['', '']).map((line, i) => (
              <span key={i} style={{ display: 'block' }}>
                {line}
              </span>
            ))}
          </span>
        </div>
      )}
    </>
  );
}
