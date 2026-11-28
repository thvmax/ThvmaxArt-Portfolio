"use client";

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { plate, type V2Project } from '@/lib/v2content';
import { workAudio } from './workAudio';

/**
 * Work page preloader — matches the calm, unhurried orbital choreography of
 * theoportfolio.framer.photos:
 *   - 000 → 100 counter over ~2.45s on a poetic S-curve (lingers softly at 000,
 *     accelerates smoothly through the middle, settles delicately on 100)
 *   - 5 upright 4:5 thumbnails (13vmin, 19vmin orbit radius) arriving sequentially
 *     at 420ms intervals while accelerating gently into a 180° clockwise orbit
 *   - At ~3.0s, the entire curtain slides cleanly upward (translateY(-100%),
 *     900ms cubic-bezier(0.76, 0, 0.24, 1)) revealing the expanding 3D wheel beneath.
 */

interface WorkPreloaderProps {
  projects: V2Project[];
  onCurtainStart: () => void;
  onExpand: () => void;
  onComplete: () => void;
}

const CARD_APPEAR_MS = [90, 510, 930, 1350, 1770];
const CARD_FADE_MS = 400;
const COUNT_DELAY_MS = 320;
const COUNT_DURATION_MS = 2130; // 320 + 2130 = 2450ms to reach 100
const ORBIT_SETTLE_MS = 2950;   // ring eases smoothly to 180° at 2.95s
const CURTAIN_START_MS = 3000;  // upward curtain lift begins
const WHEEL_EXPAND_MS = 3420;   // wheel blooms outward mid-curtain
const CURTAIN_DURATION_MS = 900;

/** Smooth S-curve for the 000 → 100 counter cadence. */
function counterEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 8 * c * c * c * c
    : 1 - Math.pow(-2 * c + 2, 4) / 2;
}

/** Graceful ease-in-out for the 0° → 180° orbital rotation. */
function orbitEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 2.2 * c * c * (1.2 - 0.4 * c)
    : 1 - Math.pow(-2 * c + 2, 2.35) / 2;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export default function WorkPreloader({
  projects,
  onCurtainStart,
  onExpand,
  onComplete,
}: WorkPreloaderProps) {
  const featured = useMemo(() => {
    const withCover = projects.filter((p) => Boolean(p.cover));
    const picks = [0, 1, 2, 3, 14].map((idx) => withCover[idx] ?? withCover[idx % withCover.length]);
    return picks.slice(0, 5);
  }, [projects]);

  const countRef = useRef<HTMLSpanElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [caption, setCaption] = useState(() => featured[0]?.name ?? '');
  const [curtainUp, setCurtainUp] = useState(false);
  const [contentOut, setContentOut] = useState(false);

  const callbacksRef = useRef({ onCurtainStart, onExpand, onComplete });
  callbacksRef.current = { onCurtainStart, onExpand, onComplete };

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      callbacksRef.current.onCurtainStart();
      callbacksRef.current.onExpand();
      callbacksRef.current.onComplete();
      return;
    }

    let raf = 0;
    let startTime = 0;
    let lastStage = -1;
    let captionCleared = false;
    let curtainFired = false;
    let expandFired = false;
    let doneFired = false;

    const tick = (now: number) => {
      if (!startTime) startTime = now;
      const elapsed = now - startTime;

      // 1. Counter 000 → 100 with calm start and graceful S-curve
      const countT = Math.max(0, Math.min(1, (elapsed - COUNT_DELAY_MS) / COUNT_DURATION_MS));
      const num = Math.min(100, Math.round(counterEase(countT) * 100));
      if (countRef.current) {
        countRef.current.textContent = String(num).padStart(3, '0');
      }

      // 2. Track arriving card stage & update quiet subtitle (clears near 83% like reference)
      let stage = 0;
      for (let i = CARD_APPEAR_MS.length - 1; i >= 0; i--) {
        if (elapsed >= CARD_APPEAR_MS[i]) {
          stage = i;
          break;
        }
      }
      if (stage !== lastStage) {
        lastStage = stage;
        workAudio.playPreloaderStep(stage);
        if (stage < 4) {
          setCaption(featured[stage]?.name ?? '');
        }
      }
      if (!captionCleared && num >= 83) {
        captionCleared = true;
        setCaption('');
      }

      // 3. Position the 5 upright 4:5 cards along the 19vmin clockwise circle (0° → 180°)
      const vmin = Math.min(window.innerWidth, window.innerHeight);
      const radius = vmin * 0.19;
      const orbitP = Math.min(1, elapsed / ORBIT_SETTLE_MS);
      const ringRotRad = orbitEase(orbitP) * Math.PI; // settles calmly at 180°

      for (let i = 0; i < featured.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const appearAt = CARD_APPEAR_MS[i];
        if (elapsed < appearAt) {
          el.style.opacity = '0';
          continue;
        }

        const pop = easeOutCubic((elapsed - appearAt) / CARD_FADE_MS);
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / featured.length + ringRotRad;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        const scale = 0.62 + 0.38 * pop;

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(4)})`;
        el.style.opacity = pop.toFixed(3);
      }

      // 4. Curtain lift handoff at 3.0s
      if (!curtainFired && elapsed >= CURTAIN_START_MS) {
        curtainFired = true;
        setContentOut(true);
        setCurtainUp(true);
        callbacksRef.current.onCurtainStart();
      }

      // 5. Wheel blooms outward mid-curtain lift
      if (!expandFired && elapsed >= WHEEL_EXPAND_MS) {
        expandFired = true;
        callbacksRef.current.onExpand();
      }

      // 6. Unmount cleanly after the 900ms curtain finishes clearing the viewport
      if (!doneFired && elapsed >= CURTAIN_START_MS + CURTAIN_DURATION_MS + 60) {
        doneFired = true;
        callbacksRef.current.onComplete();
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [featured]);

  return (
    <div
      className={`v2-wk-loader${curtainUp ? ' is-curtain-up' : ''}`}
      aria-label="Loading selected work"
      role="status"
    >
      <div className={`v2-wk-loader-stage${contentOut ? ' is-out' : ''}`}>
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
                  sizes="150px"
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
          <span className={`v2-wk-loader-caption${caption ? '' : ' is-empty'}`}>
            {caption || '\u00A0'}
          </span>
        </div>
      </div>
    </div>
  );
}
