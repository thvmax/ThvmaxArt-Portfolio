"use client";

import { useRef } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { v2Home, v2Site } from '@/lib/v2content';

gsap.registerPlugin(useGSAP);

/**
 * Hero typography.
 * Renders immediately on first paint with a crisp masked-line entrance
 * (~0.7s, instant under `prefers-reduced-motion: reduce`) — no splash lockout.
 */
export default function V2Hero() {
  const rootRef = useRef<HTMLElement | null>(null);

  useGSAP(
    () => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        gsap.set('.v2-hero-line > span', { yPercent: 0, y: 0, rotate: 0 });
        gsap.set('.v2-hero-label, .v2-hero-intro, .v2-hero-cue', { opacity: 1, y: 0 });
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.to('.v2-hero-label', { opacity: 1, y: 0, duration: 0.5 })
        .fromTo(
          '.v2-hero-line > span',
          { yPercent: 102, y: 0, rotate: 1.5 },
          { yPercent: 0, y: 0, rotate: 0, duration: 0.85, stagger: 0.065 },
          '-=0.35',
        )
        .to('.v2-hero-intro', { opacity: 1, y: 0, duration: 0.65 }, '-=0.5')
        .to('.v2-hero-cue', { opacity: 1, y: 0, duration: 0.5 }, '-=0.4');
    },
    { scope: rootRef },
  );

  return (
    <header className="v2-hero" ref={rootRef}>
      <span className="v2-hero-label">{v2Home.label}</span>
      <span className="v2-hero-label v2-hero-label--r">Based in {v2Site.based}</span>

      <h1 className="v2-hero-head">
        {v2Home.headLines.map((line, i) => (
          <span className="v2-hero-line" key={i}>
            <span>
              {line.map((seg, j) =>
                seg.i ? (
                  <em className="v2-italic" key={j}>
                    {seg.t}
                  </em>
                ) : (
                  <span key={j}>{seg.t}</span>
                ),
              )}
            </span>
          </span>
        ))}
      </h1>

      <p className="v2-hero-intro">{v2Home.intro2}</p>

      <span className="v2-hero-cue" aria-hidden="true">
        {v2Home.scrollCue}
        <i />
      </span>
    </header>
  );
}
