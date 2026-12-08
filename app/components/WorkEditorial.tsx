"use client";

import Image from 'next/image';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { plate, projectMeta, v2Work, type V2Project } from '@/lib/v2content';
import WorkPreloader from './work/WorkPreloader';
import { workAudio } from './work/workAudio';

/**
 * Work (/work) — monumental, meditative 3D orbital project showcase modeled
 * directly on the motion physics and gallery restraint of theoportfolio.framer.photos:
 *   - Massive 400×280px cards sweeping along a wide elliptical arc (Rx≈908, Ry≈1008,
 *     20° spacing) so only 2–4 projects command the viewport at once with generous air
 *   - Meditative 2.0°/s ambient drift at rest; silky ~2.2s exponential velocity decay
 *     (k = 2.55 s⁻¹) on scroll/drag with zero abrupt snapping
 *   - Pure architectural hover un-tilting in rAF (k = 11.8 s⁻¹, no image zoom/scale)
 *   - Minimal chrome: left 9-tick vertical dial + active project title, right sound
 *     toggle, and a whisper-quiet [ Scroll ] cue — keeping 100% focus on the work.
 */

const TICK_COUNT = 9;
const TICK_GAP = 9; // px between hairline ticks
const TICKS_PER_PROJECT = 3;
const STEP_RAD = (20 * Math.PI) / 180; // exact 20.0° angular spacing between slots
const IDLE_VEL = -(2.0 * Math.PI) / 180; // meditative 2.00°/s continuous upward drift
const SCROLL_DECAY_K = 2.55; // s⁻¹ exponential friction (~2.0–2.4s liquid coast tail)
const HOVER_RATE_K = 11.8; // s⁻¹ symmetric hover un-tilt smoothing (zero overshoot)
const EXPAND_DURATION_MS = 920; // silky bloom from compact center into full arc

/** Prefer crisp high-resolution landscape hero artwork for 10:7 gallery plates. */
function getCardImage(project: V2Project): string | undefined {
  return project.hero?.src ?? project.hero?.set?.[0]?.src ?? project.cover;
}

/** Smooth cubic-bezier-like ease-out for the wheel bloom entrance. */
function easeOutQuint(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 4.2);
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

const WORK_INTRO_SEEN_KEY = 'v2-work-seen';
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Remember position and whether the /work entrance has played in this session. */
let savedSlot = 0;
let workIntroSeen = false;

function hasSeenWorkIntro(): boolean {
  if (workIntroSeen) return true;
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(WORK_INTRO_SEEN_KEY) === '1') {
      workIntroSeen = true;
      return true;
    }
  } catch {}
  return false;
}

function markWorkIntroSeen(): void {
  workIntroSeen = true;
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(WORK_INTRO_SEEN_KEY, '1');
  } catch {}
}

type IntroMode = 'pending' | 'play' | 'skip' | 'done';

export default function WorkEditorial() {
  const projects = v2Work;
  const n = projects.length;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const innerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tickRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [introMode, setIntroMode] = useState<IntroMode>('pending');
  const [chromeVisible, setChromeVisible] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(() => ((Math.round(savedSlot) % n) + n) % n);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(() => workAudio.isEnabled());

  // Continuous physics & hover smoothing state — kept strictly outside React renders
  const sim = useRef({
    // Continuous slot index at 3 o'clock (increasing = wheel moves upward through projects)
    slot: savedSlot,
    scrollVel: 0, // excess angular velocity in rad/s above IDLE_VEL
    drag: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    dragVel: 0,
    hovered: -1,
    focused: ((Math.round(savedSlot) % n) + n) % n,
    lastAudioNotch: Math.round(savedSlot * 2),
    hoverProg: new Float32Array(n),
    instant: false,
    playingIntro: false,
    curtainStarted: false,
    expandStarted: false,
    expandAt: 0,
  });

  // Lock page scroll while /work is mounted so wheel scroll drives the orbital arc cleanly
  useEffect(() => {
    document.body.classList.add('v2-locked');
    return () => document.body.classList.remove('v2-locked');
  }, []);

  const handleCurtainStart = useCallback(() => {
    markWorkIntroSeen();
    sim.current.curtainStarted = true;
  }, []);

  const handleExpand = useCallback(() => {
    sim.current.expandStarted = true;
    sim.current.expandAt = performance.now();
    setChromeVisible(true);
  }, []);

  const handleLoaderComplete = useCallback(() => {
    markWorkIntroSeen();
    sim.current.playingIntro = false;
    setIntroMode('done');
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = workAudio.toggle();
    setSoundOn(next);
  }, []);

  // Main 60fps 3D orbital wheel, pure architectural hover un-tilt & left ruler dial loop
  useIsomorphicLayoutEffect(() => {
    const stage = stageRef.current;
    const plane = planeRef.current;
    if (!stage || !plane) return;

    const mountAt = performance.now();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const skipIntro = reduced || hasSeenWorkIntro();
    const st = sim.current;
    if (skipIntro) {
      st.instant = true;
      st.playingIntro = false;
      st.curtainStarted = true;
      st.expandStarted = true;
      st.expandAt = 0;
      setIntroMode('skip');
      setChromeVisible(true);
    } else {
      st.instant = false;
      st.playingIntro = true;
      setIntroMode('play');
    }

    let raf = 0;
    let lastNow = 0;
    let lastW = 0;
    let lastH = 0;
    let rx = 908;
    let ry = 1008;
    let hubX = -15;
    let hubY = 450;
    let tiltY = -16;
    let tiltX = 4;

    const measure = (w: number, h: number) => {
      lastW = w;
      lastH = h;

      let cardW: number;
      if (w >= 1100) {
        // Matches reference 1440×900: 400×280px cards on a wide Rx≈908, Ry≈1008 elliptical arc
        cardW = Math.min(416, Math.max(320, w * 0.278));
        rx = w * 0.625;
        ry = Math.max(h * 1.12, 920);
        hubX = -15;
        hubY = h * 0.5;
        tiltY = -16;
        tiltX = 4;
      } else if (w >= 700) {
        cardW = Math.min(310, Math.max(228, w * 0.33));
        rx = w * 0.58;
        ry = Math.max(h * 0.96, 700);
        hubX = -12;
        hubY = h * 0.5;
        tiltY = -16;
        tiltX = 4;
      } else {
        cardW = Math.min(244, Math.max(194, w * 0.56));
        rx = w * 0.58;
        ry = h * 0.62;
        hubX = -w * 0.04;
        hubY = h * 0.48;
        tiltY = -18;
        tiltX = 5;
      }

      const cardH = cardW * 0.7;
      stage.style.setProperty('--wk-card-w', `${cardW.toFixed(1)}px`);
      stage.style.setProperty('--wk-card-h', `${cardH.toFixed(1)}px`);
    };

    const renderFrame = (now: number, dt: number) => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      if (w !== lastW || h !== lastH) {
        measure(w, h);
      }

      // 1. Liquid motion physics: gentle 2.00°/s ambient drift + exponential velocity decay (k = 2.55 s⁻¹)
      if (dt > 0 && !st.drag && (st.instant || st.curtainStarted || reduced)) {
        const decay = Math.exp(-SCROLL_DECAY_K * dt);
        st.scrollVel *= decay;
        if (Math.abs(st.scrollVel) < 0.0003) st.scrollVel = 0;

        const idle = reduced ? 0 : IDLE_VEL;
        const totalRadVel = idle + st.scrollVel;
        // Convert angular velocity to continuous slot progression (negative angle moves upward through slots)
        st.slot -= (totalRadVel / STEP_RAD) * dt;
      }

      // 2. Entrance bloom: starts parked at center (0.375×, rotateY(-30deg) rotateX(8deg)),
      //    then glides left & expands smoothly into resting gallery geometry.
      //    Repeat visits in the same session open directly in resting geometry.
      let expand = 0;
      if (st.instant || reduced) {
        expand = 1;
      } else if (st.expandStarted) {
        expand = easeOutQuint((now - st.expandAt) / EXPAND_DURATION_MS);
      }

      const curHubX = w * 0.5 + (hubX - w * 0.5) * expand;
      const curHubY = hubY;
      const curScale = 0.375 + 0.625 * expand;
      const curTiltY = -30 + (tiltY + 30) * expand;
      const curTiltX = 8 + (tiltX - 8) * expand;

      plane.style.transform = `translate3d(${curHubX.toFixed(1)}px, ${curHubY.toFixed(1)}px, 0) scale(${curScale.toFixed(4)}) rotateY(${curTiltY.toFixed(2)}deg) rotateX(${curTiltX.toFixed(2)}deg)`;
      plane.style.opacity = st.instant || st.curtainStarted || reduced ? '1' : '0';

      // 3. Tactile audio detent tick (only during active user scroll/drag — silent during passive idle drift)
      const audioNotch = Math.round(st.slot * 2);
      if (audioNotch !== st.lastAudioNotch) {
        st.lastAudioNotch = audioNotch;
        if (st.drag || Math.abs(st.scrollVel) > 0.045) {
          const speedNorm = Math.min(1, Math.abs(st.scrollVel) * 1.4 + (st.drag ? 0.35 : 0));
          workAudio.playTick(speedNorm);
        }
      }

      // 4. Active project crossing the 3 o'clock midline
      const nearest = ((Math.round(st.slot) % n) + n) % n;
      if (nearest !== st.focused) {
        st.focused = nearest;
        setFocusedIdx(nearest);
      }

      // 5. Position each card on the wide 20° elliptical arc + smooth rAF hover un-tilt
      const hoverLerp = 1 - Math.exp(-HOVER_RATE_K * dt);

      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        const inner = innerRefs.current[i];
        if (!el || !inner) continue;

        // Shortest signed slot distance around the 21-project cycle
        let diff = (((i - st.slot) % n) + n) % n;
        if (diff > n / 2) diff -= n;

        // Smooth hover progress (symmetric exponential easing, zero overshoot)
        const targetH = st.hovered === i ? 1 : 0;
        let hp = st.hoverProg[i];
        hp += (targetH - hp) * hoverLerp;
        if (Math.abs(targetH - hp) < 0.001) hp = targetH;
        st.hoverProg[i] = hp;

        // Cull far offscreen back-arc cards cleanly
        if (Math.abs(diff) > 4.4) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const theta = diff * STEP_RAD;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const x = cosT * rx;
        const y = sinT * ry;

        // Smooth atmospheric fade only near the extreme top/bottom curve edges
        let opacity = 1;
        const absDiff = Math.abs(diff);
        if (absDiff > 2.6) {
          const fadeT = Math.max(0, Math.min(1, (4.2 - absDiff) / 1.6));
          opacity = fadeT * fadeT * (3 - 2 * fadeT);
        }

        const baseZ = 1000 + Math.round((cosT + 1) * 140);
        const zIndex = hp > 0.02 ? baseZ + 2000 : baseZ;

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(zIndex);
        el.style.pointerEvents = opacity > 0.15 ? 'auto' : 'none';

        // Pure architectural counter-rotation toward camera — no zoom, no scale distortion
        if (hp > 0.001) {
          inner.style.transform = `rotateX(${(-curTiltX * hp).toFixed(3)}deg) rotateY(${(-curTiltY * hp).toFixed(3)}deg)`;
        } else {
          inner.style.transform = '';
        }
      }

      // 6. Update the 9 left-edge vertical ruler ticks continuously with slot motion
      const continuous = st.slot * TICKS_PER_PROJECT;
      const frac = ((continuous % 1) + 1) % 1;
      const shiftY = (0.5 - frac) * TICK_GAP;
      const mid = (TICK_COUNT - 1) / 2;

      for (let k = 0; k < TICK_COUNT; k++) {
        const tickEl = tickRefs.current[k];
        if (!tickEl) continue;
        const dy = (k - mid) * TICK_GAP + shiftY;
        const dist = Math.min(1, Math.abs(dy) / (mid * TICK_GAP + 4.5));
        const widthRatio = (44 - dist * 28) / 44; // 44px center → 16px outer
        const tickOpacity = Math.max(0.18, 1 - Math.pow(dist, 1.32) * 0.82);

        tickEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scaleX(${widthRatio.toFixed(4)})`;
        tickEl.style.opacity = tickOpacity.toFixed(3);
      }
    };

    const tick = (now: number) => {
      const dt = lastNow ? Math.max(0, Math.min(0.05, (now - lastNow) / 1000)) : 1 / 60;
      lastNow = now;
      renderFrame(now, dt);
      raf = requestAnimationFrame(tick);
    };

    if (skipIntro) {
      renderFrame(mountAt, 0);
    }

    raf = requestAnimationFrame(tick);

    // Weighted, cinematic wheel scrolling (~14° per 120px notch over ~2.2s decay)
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!st.instant && !st.expandStarted && !reduced) return;
      const primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const clamped = Math.max(-140, Math.min(140, primary));
      // Add smooth velocity impulse (capped so rapid trackpad flicks stay graceful & artistic)
      st.scrollVel = Math.max(-2.6, Math.min(2.6, st.scrollVel - clamped * 0.0046));
    };

    // Smooth pointer/touch drag for touchscreens and direct manipulation
    const onPointerMove = (e: PointerEvent) => {
      if (!st.drag) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 5) {
        st.moved = true;
      }
      // Dragging upward moves forward through the projects cleanly
      const deltaSlots = -dy / Math.max(240, ry * Math.sin(STEP_RAD));
      st.slot += deltaSlots;
      const instRadVel = -(deltaSlots * STEP_RAD) * 45;
      st.dragVel = st.dragVel * 0.65 + instRadVel * 0.35;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
    };

    const onPointerUp = () => {
      if (!st.drag) return;
      st.drag = false;
      stage.classList.remove('is-dragging');
      if (st.moved) {
        st.scrollVel = Math.max(-2.2, Math.min(2.2, st.dragVel * 0.55));
      }
      st.dragVel = 0;
    };

    // Capture-phase click guard so dragging never accidentally triggers navigation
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

    // Keyboard stepping with the same liquid velocity feel
    const onKeyDown = (e: KeyboardEvent) => {
      if (!st.instant && !st.expandStarted && !reduced) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        st.scrollVel = Math.max(-2.4, st.scrollVel - STEP_RAD * SCROLL_DECAY_K);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        st.scrollVel = Math.min(2.4, st.scrollVel + STEP_RAD * SCROLL_DECAY_K);
      }
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      savedSlot = st.slot;
      if (
        st.playingIntro &&
        (performance.now() - mountAt > 250 || window.location.pathname.replace(/\/$/, '') !== '/work')
      ) {
        markWorkIntroSeen();
      }
      cancelAnimationFrame(raf);
      stage.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [n]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const st = sim.current;
    st.drag = true;
    st.moved = false;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.dragVel = 0;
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
  const isInstant = introMode === 'skip';

  return (
    <section className={`v2-wk${isInstant ? ' is-instant' : ''}`} aria-label="Selected work">
      <h1 className="v2-sr-only">Selected work</h1>

      {introMode === 'play' && (
        <WorkPreloader
          projects={projects}
          onCurtainStart={handleCurtainStart}
          onExpand={handleExpand}
          onComplete={handleLoaderComplete}
        />
      )}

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
            return (
              <Link
                key={project.slug}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                href={`/work/${project.slug}`}
                className="v2-wk-card"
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
                <span
                  ref={(el) => {
                    innerRefs.current[i] = el;
                  }}
                  className="v2-wk-card-inner"
                >
                  <span
                    className="v2-wk-card-media"
                    style={{ background: plate(project.accent) }}
                  >
                    {imgSrc ? (
                      <Image
                        src={imgSrc}
                        alt=""
                        fill
                        sizes="(max-width: 700px) 60vw, (max-width: 1100px) 36vw, 480px"
                        className="v2-wk-card-img"
                        priority={i < 5}
                      />
                    ) : (
                      <span className="v2-wk-card-plate">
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
      <div className={`v2-wk-dial v2-wk-blend${chromeVisible ? ' is-in' : ''}`} aria-live="polite">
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

      {/* Right-edge (desktop) / below-dial (compact) procedural sound toggle */}
      <button
        type="button"
        className={`v2-wk-sound v2-wk-blend${chromeVisible ? ' is-in' : ''}`}
        aria-pressed={soundOn}
        onClick={handleToggleSound}
        data-cursor="hover"
      >
        <SoundIcon active={soundOn} />
        <span>{soundOn ? 'SOUND ON' : 'SOUND OFF'}</span>
      </button>

      {/* Whisper-quiet bottom-left scroll cue (desktop only) */}
      <span className={`v2-wk-scroll v2-wk-blend${chromeVisible ? ' is-in' : ''}`} aria-hidden="true">
        [ Scroll ]
      </span>
    </section>
  );
}
