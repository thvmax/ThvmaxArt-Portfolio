"use client";

import Image from 'next/image';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { plate, projectMeta, v2Work, type V2Project } from '@/lib/v2content';
import WorkPreloader from './work/WorkPreloader';
import { workAudio } from './work/workAudio';

/**
 * Work (/work) — 3D orbital project wheel with precision left-edge ruler dial,
 * card-flattening hover physics, procedural Web Audio sound synthesis,
 * staggered kinetic bio, and orbital 5-card preloader.
 */

const TICK_COUNT = 9;
const TICK_GAP = 9; // px between hairline ticks
const TICKS_PER_PROJECT = 3;
const WHEEL_ENTRANCE_MS = 960;

const BIO_COPY =
  'Creative director in Dubai. Campaigns, brand systems, motion and product design for bold brands, start to finish.';

/** Prefer high-resolution landscape hero artwork for 10:7 wheel cards, falling back to cover. */
function getCardImage(project: V2Project): string | undefined {
  return project.hero?.src ?? project.hero?.set?.[0]?.src ?? project.cover;
}

/** Smooth cubic ease-out for entrance choreography. */
function easeOutQuart(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 4);
}

/** Split headline copy into word/character tokens for staggered kinetic reveal. */
function buildBioTokens(text: string) {
  let charIndex = 0;
  return text.split(' ').map((word, wIdx) => {
    const chars = Array.from(word).map((ch) => ({ ch, ci: charIndex++ }));
    charIndex++; // small beat between words
    return { word, wIdx, chars };
  });
}

function SoundIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 6.2H5.2L8.5 3.3V12.7L5.2 9.8H2.5V6.2Z" />
      {active ? (
        <>
          <path d="M10.5 6.1a2.6 2.6 0 0 1 0 3.8" />
          <path d="M12.2 4.5a4.9 4.9 0 0 1 0 7" />
        </>
      ) : (
        <>
          <path d="M10.7 6.1L13.7 9.9" />
          <path d="M13.7 6.1L10.7 9.9" />
        </>
      )}
    </svg>
  );
}

/** Remember wheel angle within the session when returning from a case study. */
let savedWheelAngle = 0;

export default function WorkEditorial() {
  const projects = v2Work;
  const n = projects.length;
  const stepAngle = (Math.PI * 2) / n;

  const bioTokens = useMemo(() => buildBioTokens(BIO_COPY), []);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const tickRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [showLoader, setShowLoader] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(() => workAudio.isEnabled());
  const [localTime, setLocalTime] = useState<string>('');

  // Mutable animation & input state kept strictly outside React's render loop
  const sim = useRef({
    angle: savedWheelAngle,
    targetAngle: savedWheelAngle,
    velocity: 0,
    drag: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    hovered: -1,
    focused: 0,
    lastAudioNotch: Math.round((savedWheelAngle / stepAngle) * 2),
    revealed: false,
    revealAt: 0,
  });

  // Sync live Dubai time on client only (prevents SSR hydration mismatch)
  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Dubai',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }).format(new Date());
        setLocalTime(formatted);
      } catch {
        setLocalTime('');
      }
    };
    updateClock();
    const id = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Lock page scroll while /work is mounted so wheel scroll drives the orbital ring cleanly
  useEffect(() => {
    document.body.classList.add('v2-locked');
    return () => document.body.classList.remove('v2-locked');
  }, []);

  const handleReveal = useCallback(() => {
    setRevealed(true);
    sim.current.revealed = true;
    sim.current.revealAt = performance.now();
  }, []);

  const handleLoaderComplete = useCallback(() => {
    setShowLoader(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = workAudio.toggle();
    setSoundOn(next);
  }, []);

  // Main 60fps 3D orbital wheel + left ruler dial rAF loop
  useEffect(() => {
    const stage = stageRef.current;
    const plane = planeRef.current;
    if (!stage || !plane) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const st = sim.current;
    if (reduced) {
      st.revealed = true;
      st.revealAt = 0;
    }

    let raf = 0;
    let lastW = 0;
    let lastH = 0;
    let radius = 480;
    let cx = 420;
    let cy = 450;
    let tiltY = -16;
    let tiltX = 4;

    const measure = (w: number, h: number) => {
      lastW = w;
      lastH = h;

      let cardW: number;
      if (w >= 1100) {
        // Keep the entire orbital arc comfortably framed between the top nav
        // and the bottom footer, with generous left breathing room for the dial & bio.
        cardW = Math.min(286, Math.max(210, w * 0.195));
        const cardH = cardW * 0.7;
        const safeHalfH = Math.max(170, (h - 178) * 0.5);
        radius = Math.min(safeHalfH - cardH * 0.5, w * 0.25);
        cx = Math.max(w * 0.52, w - 160 - radius - cardW * 0.55);
        cy = h * 0.495;
        tiltY = -16;
        tiltX = 4;
      } else if (w >= 700) {
        cardW = Math.min(210, Math.max(150, w * 0.23));
        const cardH = cardW * 0.7;
        const safeHalfH = Math.max(150, (h - 210) * 0.5);
        radius = Math.min(safeHalfH - cardH * 0.5, w * 0.28);
        cx = w * 0.54;
        cy = h * 0.45;
        tiltY = -18;
        tiltX = 5;
      } else {
        cardW = Math.min(156, Math.max(122, w * 0.34));
        const cardH = cardW * 0.7;
        radius = Math.min(h * 0.19, w * 0.30, (w - cardW - 18) * 0.48);
        cx = w * 0.51;
        cy = h * 0.36;
        tiltY = -20;
        tiltX = 6;
      }

      const cardH = cardW * 0.7;
      stage.style.setProperty('--wk-card-w', `${cardW.toFixed(1)}px`);
      stage.style.setProperty('--wk-card-h', `${cardH.toFixed(1)}px`);
      plane.style.setProperty('--wk-tilt-y', `${tiltY}deg`);
      plane.style.setProperty('--wk-tilt-x', `${tiltX}deg`);
    };

    const tick = (now: number) => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (w !== lastW || h !== lastH) {
        measure(w, h);
      }

      // Smooth inertial damping toward targetAngle
      const delta = st.targetAngle - st.angle;
      st.angle += delta * 0.115;
      if (Math.abs(delta) < 0.0001) {
        st.angle = st.targetAngle;
      }

      // Entrance progress: compressed bottom-center -> resting left-anchored 3D orbital arc
      let intro = 0;
      if (reduced) {
        intro = 1;
      } else if (st.revealed) {
        intro = easeOutQuart((now - st.revealAt) / WHEEL_ENTRANCE_MS);
      }

      const curCx = w * 0.5 + (cx - w * 0.5) * intro;
      const curCy = h * 0.68 + (cy - h * 0.68) * intro;
      const curScale = 0.48 + 0.52 * intro;
      const curTiltY = tiltY - 14 * (1 - intro);
      const curTiltX = tiltX + 4 * (1 - intro);

      plane.style.transform = `translate3d(${curCx.toFixed(1)}px, ${curCy.toFixed(1)}px, 0) scale(${curScale.toFixed(4)}) rotateY(${curTiltY.toFixed(2)}deg) rotateX(${curTiltX.toFixed(2)}deg)`;
      plane.style.opacity = st.revealed || reduced ? Math.min(1, intro * 1.45).toFixed(3) : '0';

      // Trigger crisp mechanical tick sound as slots cross the focus line
      const audioNotch = Math.round((st.angle / stepAngle) * 2);
      if (audioNotch !== st.lastAudioNotch) {
        st.lastAudioNotch = audioNotch;
        const speedNorm = Math.min(1, Math.abs(delta) * 5.5);
        workAudio.playTick(speedNorm);
      }

      // Determine active project closest to 3 o'clock (angle = 0)
      const nearest = (((-Math.round(st.angle / stepAngle)) % n) + n) % n;
      if (nearest !== st.focused) {
        st.focused = nearest;
        setFocusedIdx(nearest);
      }

      // Position each of the N cards around the tilted circular orbital ring
      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const theta = i * stepAngle + st.angle;
        const cosT = Math.cos(theta); // +1 at 3 o'clock (front focus), -1 at 9 o'clock (far back)
        const sinT = Math.sin(theta);

        const x = cosT * radius;
        const y = sinT * radius;

        // Smooth atmospheric fade as cards sweep behind on the left half of the wheel
        // so the left dial, sound toggle, and bio stay crisp and uncluttered.
        let opacity = 1;
        if (cosT < 0.14) {
          const tFade = Math.max(0, Math.min(1, (cosT + 0.38) / 0.52));
          opacity = tFade * tFade * (3 - 2 * tFade);
        }

        const isHovered = st.hovered === i;
        const baseZ = 1000 + Math.round((cosT + 1) * 140);
        const zIndex = isHovered ? baseZ + 2000 : baseZ;

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(zIndex);
        el.style.pointerEvents = opacity > 0.14 ? 'auto' : 'none';
      }

      // Update the 9 left-edge vertical ruler ticks continuously with wheel motion
      const continuous = (st.angle / stepAngle) * TICKS_PER_PROJECT;
      const frac = ((continuous % 1) + 1) % 1;
      const shiftY = (frac - 0.5) * TICK_GAP;
      const mid = (TICK_COUNT - 1) / 2;

      for (let k = 0; k < TICK_COUNT; k++) {
        const tickEl = tickRefs.current[k];
        if (!tickEl) continue;
        const dy = (k - mid) * TICK_GAP + shiftY;
        const dist = Math.min(1, Math.abs(dy) / (mid * TICK_GAP + 4.5));
        const widthRatio = (44 - dist * 28) / 44; // 44px center -> 16px outer
        const tickOpacity = Math.max(0.18, 1 - Math.pow(dist, 1.32) * 0.82);

        tickEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scaleX(${widthRatio.toFixed(4)})`;
        tickEl.style.opacity = tickOpacity.toFixed(3);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    // Wheel scroll (both vertical and horizontal) rotates the 3D orbital ring
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!st.revealed && !reduced) return;
      const primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const clamped = Math.max(-140, Math.min(140, primary));
      st.targetAngle -= clamped * 0.0023;
    };

    // Pointer drag (mouse & touch)
    const onPointerMove = (e: PointerEvent) => {
      if (!st.drag) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 5) {
        st.moved = true;
      }
      // Vertical drag along the right-hand arc feels directly physical; horizontal also contributes
      const deltaAngle = (dy * 0.0038 + dx * 0.0018);
      st.targetAngle += deltaAngle;
      st.velocity = st.velocity * 0.55 + deltaAngle * 0.45;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
    };

    const onPointerUp = () => {
      if (!st.drag) return;
      st.drag = false;
      stage.classList.remove('is-dragging');
      if (st.moved) {
        // Gentle inertial carry-through on release
        st.targetAngle += st.velocity * 6.5;
      }
      st.velocity = 0;
    };

    // Capture-phase click guard so dragging never accidentally opens a case study
    const onClickCapture = (e: MouseEvent) => {
      const link = (e.target as HTMLElement | null)?.closest?.('a.v2-wk-card') as HTMLElement | null;
      if (!link || !stage.contains(link)) return;
      if (st.moved) {
        e.preventDefault();
        e.stopPropagation();
        st.moved = false;
        return;
      }
      workAudio.playSelect();
    };

    // Keyboard stepping for accessibility
    const onKeyDown = (e: KeyboardEvent) => {
      if (!st.revealed && !reduced) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        st.targetAngle -= stepAngle;
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        st.targetAngle += stepAngle;
      }
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      savedWheelAngle = st.angle;
      cancelAnimationFrame(raf);
      stage.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [n, stepAngle]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const st = sim.current;
    st.drag = true;
    st.moved = false;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.velocity = 0;
    stageRef.current?.classList.add('is-dragging');
  };

  const handleCardEnter = (idx: number, pointerType: string) => {
    if (pointerType !== 'mouse') return;
    sim.current.hovered = idx;
    setHoveredIdx(idx);
    workAudio.playHover();
  };

  const handleCardLeave = (idx: number, pointerType: string) => {
    if (pointerType !== 'mouse') return;
    if (sim.current.hovered === idx) {
      sim.current.hovered = -1;
      setHoveredIdx(null);
    }
  };

  const activeProject = projects[hoveredIdx ?? focusedIdx] ?? projects[0];

  return (
    <section className="v2-wk" aria-label="Selected work showcase">
      {showLoader && (
        <WorkPreloader
          projects={projects}
          onReveal={handleReveal}
          onComplete={handleLoaderComplete}
        />
      )}

      {/* Top-left contextual studio & Dubai live clock (desktop only, sits in open space beside centred nav) */}
      <div className={`v2-wk-loc v2-wk-blend${revealed ? ' is-in' : ''}`} aria-hidden={!localTime}>
        <span className="v2-wk-loc-city">Dubai, UAE</span>
        <span className="v2-wk-loc-time">
          Local time{localTime ? ` · ${localTime}` : ''}
        </span>
      </div>

      {/* Interactive 3D orbital wheel stage */}
      <div
        ref={stageRef}
        className="v2-wk-stage"
        onPointerDown={onPointerDown}
        data-lenis-prevent
      >
        <div ref={planeRef} className="v2-wk-plane">
          {projects.map((project, i) => {
            const imgSrc = getCardImage(project);
            const isHovered = hoveredIdx === i;
            return (
              <Link
                key={project.slug}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                href={`/work/${project.slug}`}
                className={`v2-wk-card${isHovered ? ' is-hovered' : ''}`}
                aria-label={`${project.name} — ${projectMeta(project)}`}
                onPointerEnter={(e) => handleCardEnter(i, e.pointerType)}
                onPointerLeave={(e) => handleCardLeave(i, e.pointerType)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    sim.current.hovered = i;
                    setHoveredIdx(i);
                  }
                }}
                onBlur={() => {
                  if (sim.current.hovered === i) {
                    sim.current.hovered = -1;
                    setHoveredIdx(null);
                  }
                }}
                draggable={false}
                data-cursor="hover"
              >
                <span className="v2-wk-card-inner">
                  <span
                    className="v2-wk-card-media"
                    style={{ background: plate(project.accent) }}
                  >
                    {imgSrc ? (
                      <Image
                        src={imgSrc}
                        alt=""
                        fill
                        sizes="(max-width: 700px) 44vw, (max-width: 1100px) 28vw, 400px"
                        className="v2-wk-card-img"
                        priority={i < 5}
                      />
                    ) : (
                      <span className="v2-wk-card-plate">
                        <span className="v2-wk-card-plate-meta">{project.cat}</span>
                        <span className="v2-wk-card-plate-name">{project.name}</span>
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Left-edge 9-tick vertical ruler dial & active project title */}
      <div className={`v2-wk-dial v2-wk-blend${revealed ? ' is-in' : ''}`} aria-live="polite">
        <div className="v2-wk-ticks" aria-hidden="true">
          {Array.from({ length: TICK_COUNT }, (_, k) => (
            <span
              key={k}
              ref={(el) => {
                tickRefs.current[k] = el;
              }}
              className="v2-wk-tick"
            />
          ))}
        </div>
        <span key={activeProject.slug} className="v2-wk-active-title">
          {activeProject.name}
        </span>
      </div>

      {/* Right-edge (desktop) / below-dial (tablet & mobile) procedural sound toggle */}
      <button
        type="button"
        className={`v2-wk-sound v2-wk-blend${revealed ? ' is-in' : ''}`}
        aria-pressed={soundOn}
        onClick={handleToggleSound}
        data-cursor="hover"
      >
        <SoundIcon active={soundOn} />
        <span>{soundOn ? 'SOUND ON' : 'SOUND OFF'}</span>
      </button>

      {/* Bottom-left editorial statement with staggered per-character reveal */}
      <h1 className={`v2-wk-bio v2-wk-blend${revealed ? ' is-in' : ''}`}>
        {bioTokens.map(({ wIdx, chars }) => (
          <span key={wIdx} className="v2-wk-word">
            {chars.map(({ ch, ci }) => (
              <span
                key={ci}
                className="v2-wk-char"
                style={{ transitionDelay: `${Math.min(ci * 6, 460)}ms` }}
              >
                {ch}
              </span>
            ))}
            {' '}
          </span>
        ))}
      </h1>

      {/* Bottom minimal editorial footer */}
      <footer className={`v2-wk-foot v2-wk-blend${revealed ? ' is-in' : ''}`}>
        <span className="v2-wk-foot-scroll">[ Scroll ]</span>
        <span className="v2-wk-foot-scope">Art direction, motion and product design</span>
        <span className="v2-wk-foot-right">
          <span>THVMAX</span>
          <span className="v2-wk-foot-year">© 2026</span>
        </span>
      </footer>
    </section>
  );
}
