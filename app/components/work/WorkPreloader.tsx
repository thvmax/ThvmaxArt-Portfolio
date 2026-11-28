"use client";

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { plate, type V2Project } from '@/lib/v2content';
import { workAudio } from './workAudio';

/**
 * Work page preloader — replicates the orbital 5-card loading sequence:
 *   - Centered zero-padded 3-digit counter (000 → 100) + cycling project caption
 *   - 5 portrait project thumbnails appearing sequentially in a clockwise orbit
 *     while staying upright with subtle editorial tilt
 *   - On reaching 100, holds briefly then clears smoothly as the 3D orbital
 *     wheel rises and expands underneath.
 */

interface WorkPreloaderProps {
  projects: V2Project[];
  onReveal: () => void;
  onComplete: () => void;
}

const THRESHOLDS = [0.0, 0.12, 0.34, 0.58, 0.8];
const TILTS = [-1.4, 1.8, -1.1, 1.5, -1.7]; // subtle organic editorial tilt per slot (deg)
const LOAD_DURATION_MS = 2050;
const HOLD_AT_100_MS = 220;
const EXIT_DURATION_MS = 620;

// Smooth editorial progress curve: confident launch, subtle mid breath, crisp finish to 100
function easeProgress(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 4 * c * c * c
    : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export default function WorkPreloader({ projects, onReveal, onComplete }: WorkPreloaderProps) {
  // Pick 5 visually strong projects with real portrait covers
  const featured = useMemo(() => {
    const withCover = projects.filter((p) => Boolean(p.cover));
    const picks = [0, 1, 2, 3, 14].map((idx) => withCover[idx] ?? withCover[idx % withCover.length]);
    return picks.slice(0, 5);
  }, [projects]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLSpanElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [captionIndex, setCaptionIndex] = useState(0);
  const [exiting, setExiting] = useState(false);

  const callbacksRef = useRef({ onReveal, onComplete });
  callbacksRef.current = { onReveal, onComplete };

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      callbacksRef.current.onReveal();
      callbacksRef.current.onComplete();
      return;
    }

    let raf = 0;
    let revealed = false;
    let finished = false;
    let lastStage = -1;
    let startTime = 0;

    const tick = (now: number) => {
      if (!startTime) startTime = now;
      const elapsed = now - startTime;
      const rawP = Math.min(1, elapsed / LOAD_DURATION_MS);
      const p = easeProgress(rawP);

      // Update zero-padded counter directly in DOM (zero React re-renders per frame)
      const num = Math.min(100, Math.round(p * 100));
      if (countRef.current) {
        countRef.current.textContent = String(num).padStart(3, '0');
      }

      // Determine how many thumbnails have arrived & which project caption is active
      let stage = 0;
      for (let i = THRESHOLDS.length - 1; i >= 0; i--) {
        if (rawP >= THRESHOLDS[i]) {
          stage = i;
          break;
        }
      }
      if (stage !== lastStage) {
        lastStage = stage;
        setCaptionIndex(stage);
        workAudio.playPreloaderStep(stage);
      }

      // Compute viewport-scaled orbit radius
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const radius = Math.max(124, Math.min(204, Math.min(vw, vh) * 0.235));

      // Continuous clockwise orbit (~170 deg total travel across load + hold)
      const totalOrbitTime = LOAD_DURATION_MS + HOLD_AT_100_MS;
      const orbitP = Math.min(1.12, elapsed / totalOrbitTime);
      const globalRot = orbitP * Math.PI * 0.96;

      // Subtle expansion during exit dissolve
      const exitElapsed = Math.max(0, elapsed - totalOrbitTime);
      const exitP = Math.min(1, exitElapsed / EXIT_DURATION_MS);
      const exitEase = 1 - Math.pow(1 - exitP, 3);

      for (let i = 0; i < featured.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const appearAt = THRESHOLDS[i];
        if (rawP < appearAt) {
          el.style.opacity = '0';
          continue;
        }

        // Crisp spring-like pop-in for each arriving card
        const localT = Math.min(1, (rawP - appearAt) / 0.14);
        const pop = 1 - Math.pow(1 - localT, 3);

        // Evenly spaced 72° apart starting from 12 o'clock (-PI/2), rotating clockwise
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / featured.length + globalRot;
        const r = radius * (0.94 + 0.06 * pop + 0.16 * exitEase);
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        const scale = (0.76 + 0.24 * pop) * (1 - 0.18 * exitEase);
        const opacity = Math.min(1, pop * 1.4) * (1 - exitEase);

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${TILTS[i]}deg) scale(${scale.toFixed(4)})`;
        el.style.opacity = opacity.toFixed(3);
      }

      // Trigger simultaneous wheel entrance right when hold finishes
      if (!revealed && elapsed >= totalOrbitTime) {
        revealed = true;
        setExiting(true);
        callbacksRef.current.onReveal();
      }

      if (exitP >= 1 && !finished) {
        finished = true;
        callbacksRef.current.onComplete();
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [featured]);

  const activeName = featured[captionIndex]?.name ?? '';

  return (
    <div
      ref={rootRef}
      className={`v2-wk-loader${exiting ? ' is-exiting' : ''}`}
      aria-label="Loading selected work"
      role="status"
    >
      <div className="v2-wk-loader-orbit" aria-hidden="true">
        {featured.map((project, i) => (
          <div
            key={project.slug}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            className="v2-wk-loader-card"
            style={{ background: plate(project.accent) }}
          >
            {project.cover && (
              <Image
                src={project.cover}
                alt=""
                fill
                priority
                sizes="128px"
                className="v2-wk-loader-img"
              />
            )}
          </div>
        ))}
      </div>

      <div className="v2-wk-loader-center">
        <span ref={countRef} className="v2-wk-loader-count">
          000
        </span>
        <span className="v2-wk-loader-caption">{activeName}</span>
      </div>
    </div>
  );
}
