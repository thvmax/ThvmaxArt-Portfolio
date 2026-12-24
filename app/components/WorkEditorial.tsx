"use client";

import Image from 'next/image';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { plate, projectMeta, v2Site, v2Work, type V2Project } from '@/lib/v2content';
import ArrowUpRight from './ArrowUpRight';
import { workAudio } from './work/workAudio';

/**
 * Work (/work) — Filterable editorial project archive with an optional desktop
 * 3D Orbital Wheel showcase mode.
 *
 * - Default view: scannable, filterable grid/index on mobile and desktop (zero
 *   preloader wait, zero scroll lock, full keyboard & pinch-zoom freedom).
 * - Optional desktop 3D Wheel mode (`>=901px`, viewport height `>=600px`):
 *   pauses drift on hover/focus or via explicit Pause button (WCAG 2.2.2),
 *   snaps focused cards into view, uses ResizeObserver instead of per-frame
 *   layout polling, sleeps RAF when idle/hidden, and uses frosted scrims.
 */

type Discipline = 'All' | 'Campaign' | 'Social' | 'Print' | 'Identity' | 'Product';
type ViewMode = 'index' | 'wheel';

const DISCIPLINES: Discipline[] = ['All', 'Campaign', 'Social', 'Print', 'Identity', 'Product'];

function matchesDiscipline(p: V2Project, d: Discipline): boolean {
  if (d === 'All') return true;
  const cat = p.cat.toLowerCase();
  switch (d) {
    case 'Campaign':
      return cat.includes('campaign') || cat.includes('ar') || cat.includes('employer') || cat.includes('key visual') || cat.includes('environmental') || cat.includes('retouch');
    case 'Social':
      return cat.includes('social');
    case 'Print':
      return cat.includes('print') || cat.includes('editorial') || cat.includes('retail');
    case 'Identity':
      return cat.includes('identity') || cat.includes('logo');
    case 'Product':
      return cat.includes('product') || cat.includes('ui');
  }
}

const TICK_COUNT = 9;
const TICK_GAP = 9;
const TICKS_PER_PROJECT = 3;
const STEP_RAD = (20 * Math.PI) / 180;
const IDLE_VEL = -(2.0 * Math.PI) / 180;
const SCROLL_DECAY_K = 2.55;
const HOVER_RATE_K = 11.8;

function getCardImage(project: V2Project): string | undefined {
  return project.hero?.src ?? project.hero?.set?.[0]?.src ?? project.cover;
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

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function WorkEditorial() {
  const [discipline, setDiscipline] = useState<Discipline>('All');
  const [viewMode, setViewMode] = useState<ViewMode>('index');
  const [wheelSupported, setWheelSupported] = useState(false);

  const filtered = useMemo(
    () => v2Work.filter((p) => matchesDiscipline(p, discipline)),
    [discipline],
  );

  // Allow 3D Wheel mode only on desktop viewports with sufficient height & non-reduced motion
  useEffect(() => {
    const check = () => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const ok = !reduced && window.innerWidth >= 901 && window.innerHeight >= 600;
      setWheelSupported(ok);
      if (!ok) setViewMode('index');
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

  const canUseWheel = wheelSupported && filtered.length >= 4;
  const activeView: ViewMode = viewMode === 'wheel' && canUseWheel ? 'wheel' : 'index';

  return (
    <section className="v2-work-page" aria-label="Selected work">
      <header className={`v2-work-bar${activeView === 'wheel' ? ' v2-work-bar--wheel' : ''}`}>
        <div className="v2-work-bar-top">
          <div>
            <span className="v2-label v2-label--accent">SELECTED WORK</span>
            <h1 className="v2-work-bar-title">
              {filtered.length} {filtered.length === 1 ? 'project' : 'projects'}
              {discipline !== 'All' ? ` — ${discipline}` : ''}
            </h1>
          </div>

          {canUseWheel && (
            <div className="v2-work-view-toggle" role="group" aria-label="Layout view">
              <button
                type="button"
                className={`v2-chip${activeView === 'index' ? ' is-active' : ''}`}
                aria-pressed={activeView === 'index'}
                onClick={() => setViewMode('index')}
                data-cursor="hover"
              >
                Index
              </button>
              <button
                type="button"
                className={`v2-chip${activeView === 'wheel' ? ' is-active' : ''}`}
                aria-pressed={activeView === 'wheel'}
                onClick={() => setViewMode('wheel')}
                data-cursor="hover"
              >
                3D Wheel
              </button>
            </div>
          )}
        </div>

        <div className="v2-work-filters" role="group" aria-label="Filter by discipline">
          {DISCIPLINES.map((d) => {
            const count = v2Work.filter((p) => matchesDiscipline(p, d)).length;
            const active = discipline === d;
            return (
              <button
                key={d}
                type="button"
                className={`v2-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setDiscipline(d)}
                data-cursor="hover"
              >
                <span>{d}</span>
                <span className="v2-chip-count">{count}</span>
              </button>
            );
          })}
        </div>
      </header>

      {activeView === 'wheel' ? (
        <OrbitalWheel projects={filtered} onExitWheel={() => setViewMode('index')} />
      ) : (
        <>
          <div className="v2-work-grid">
            {filtered.map((project, i) => {
              const imgSrc = getCardImage(project);
              const globalNum = String(v2Work.findIndex((p) => p.slug === project.slug) + 1).padStart(2, '0');
              return (
                <Link
                  key={project.slug}
                  href={`/work/${project.slug}`}
                  className="v2-work-card"
                  data-cursor="hover"
                >
                  <div
                    className="v2-work-card-media"
                    style={{ background: plate(project.accent, 136) }}
                  >
                    {imgSrc ? (
                      <Image
                        src={imgSrc}
                        alt={project.name}
                        fill
                        sizes="(max-width: 640px) 92vw, (max-width: 1100px) 46vw, 30vw"
                        className="v2-work-card-img"
                        priority={i < 3}
                      />
                    ) : (
                      <span className="v2-work-card-nda">
                        <span className="v2-work-card-nda-badge">NDA · CASE STUDY</span>
                        <span className="v2-work-card-nda-title">{project.name}</span>
                      </span>
                    )}
                    <span className="v2-work-card-num" aria-hidden="true">
                      {globalNum}
                    </span>
                    <span className="v2-work-card-arrow" aria-hidden="true">
                      <ArrowUpRight />
                    </span>
                  </div>
                  <div className="v2-work-card-info">
                    <h2 className="v2-work-card-title">{project.name}</h2>
                    <span className="v2-work-card-meta">{projectMeta(project)}</span>
                  </div>
                </Link>
              );
            })}
          </div>

          <footer className="v2-home-foot">
            <span>{v2Site.owner}</span>
            <span>{v2Site.copyright}</span>
          </footer>
        </>
      )}
    </section>
  );
}

/* ── Optional Desktop 3D Orbital Wheel Showcase ───────────────────────── */

function OrbitalWheel({
  projects,
  onExitWheel,
}: {
  projects: V2Project[];
  onExitWheel: () => void;
}) {
  const n = projects.length;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const innerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tickRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [focusedIdx, setFocusedIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [driftPaused, setDriftPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(() => workAudio.isEnabled());
  const [liveStatus, setLiveStatus] = useState('');

  const sim = useRef({
    slot: 0,
    targetSlot: null as number | null,
    scrollVel: 0,
    drag: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    dragVel: 0,
    hovered: -1,
    keyboardFocused: -1,
    focused: 0,
    paused: false,
    lastAudioNotch: 0,
    hoverProg: new Float32Array(n),
  });

  useEffect(() => {
    sim.current.slot = 0;
    sim.current.targetSlot = null;
    sim.current.scrollVel = 0;
    sim.current.focused = 0;
    sim.current.hovered = -1;
    sim.current.keyboardFocused = -1;
    sim.current.hoverProg = new Float32Array(n);
    setFocusedIdx(0);
    setHoveredIdx(null);
  }, [n]);

  useEffect(() => {
    sim.current.paused = driftPaused;
  }, [driftPaused]);

  // Lock body scroll strictly while desktop 3D wheel mode is active
  useEffect(() => {
    document.body.classList.add('v2-locked');
    return () => document.body.classList.remove('v2-locked');
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundOn(workAudio.toggle());
  }, []);

  useIsomorphicLayoutEffect(() => {
    const stage = stageRef.current;
    const plane = planeRef.current;
    if (!stage || !plane) return;

    const st = sim.current;
    let raf = 0;
    let lastNow = 0;
    let hidden = document.hidden;

    let stageW = stage.clientWidth;
    let stageH = stage.clientHeight;
    let rx = 908;
    let ry = 1008;
    let hubX = -15;
    let hubY = 450;
    let tiltY = -16;
    let tiltX = 4;

    const measure = (w: number, h: number) => {
      stageW = w;
      stageH = h;
      if (!w || !h) return;

      const cardW = w >= 1100 ? Math.min(416, Math.max(320, w * 0.278)) : Math.min(310, Math.max(240, w * 0.32));
      rx = w >= 1100 ? w * 0.625 : w * 0.58;
      ry = w >= 1100 ? Math.max(h * 1.12, 920) : Math.max(h * 0.96, 700);
      hubX = w >= 1100 ? -15 : -12;
      hubY = h * 0.53;
      tiltY = -16;
      tiltX = 4;

      stage.style.setProperty('--wk-card-w', `${cardW.toFixed(1)}px`);
      stage.style.setProperty('--wk-card-h', `${(cardW * 0.7).toFixed(1)}px`);
    };

    measure(stageW, stageH);

    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) {
        measure(box.width, box.height);
        ensureRunning();
      }
    });
    ro.observe(stage);

    const isMotionIdle = () => {
      const hoverActive = st.hovered >= 0 || st.keyboardFocused >= 0;
      const driftActive = !st.paused && !hoverActive && !st.drag;
      if (driftActive || st.drag || st.targetSlot !== null || Math.abs(st.scrollVel) > 0.0005) {
        return false;
      }
      for (let i = 0; i < n; i++) {
        const target = st.hovered === i || st.keyboardFocused === i ? 1 : 0;
        if (Math.abs((st.hoverProg[i] ?? 0) - target) > 0.002) return false;
      }
      return true;
    };

    const renderFrame = (dt: number) => {
      if (!stageW || !stageH) return;

      const hoverOrFocusPaused = st.hovered >= 0 || st.keyboardFocused >= 0;

      if (dt > 0 && !st.drag) {
        if (st.targetSlot !== null) {
          const delta = st.targetSlot - st.slot;
          const step = delta * (1 - Math.exp(-10 * dt));
          st.slot += step;
          if (Math.abs(delta) < 0.004) {
            st.slot = st.targetSlot;
            st.targetSlot = null;
          }
          st.scrollVel = 0;
        } else {
          const decay = Math.exp(-SCROLL_DECAY_K * dt);
          st.scrollVel *= decay;
          if (Math.abs(st.scrollVel) < 0.0003) st.scrollVel = 0;

          const idle = st.paused || hoverOrFocusPaused ? 0 : IDLE_VEL;
          const totalRadVel = idle + st.scrollVel;
          st.slot -= (totalRadVel / STEP_RAD) * dt;
        }
      }

      plane.style.transform = `translate3d(${hubX.toFixed(1)}px, ${hubY.toFixed(1)}px, 0) rotateY(${tiltY}deg) rotateX(${tiltX}deg)`;
      plane.style.opacity = '1';

      const audioNotch = Math.round(st.slot * 2);
      if (audioNotch !== st.lastAudioNotch) {
        st.lastAudioNotch = audioNotch;
        if (st.drag || Math.abs(st.scrollVel) > 0.045) {
          const speedNorm = Math.min(1, Math.abs(st.scrollVel) * 1.4 + (st.drag ? 0.35 : 0));
          workAudio.playTick(speedNorm);
        }
      }

      const nearest = ((Math.round(st.slot) % n) + n) % n;
      if (nearest !== st.focused) {
        st.focused = nearest;
        setFocusedIdx(nearest);
      }

      const hoverLerp = dt > 0 ? 1 - Math.exp(-HOVER_RATE_K * dt) : 1;

      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        const inner = innerRefs.current[i];
        if (!el || !inner) continue;

        let diff = (((i - st.slot) % n) + n) % n;
        if (diff > n / 2) diff -= n;

        const targetH = st.hovered === i || st.keyboardFocused === i ? 1 : 0;
        let hp = st.hoverProg[i] ?? 0;
        hp += (targetH - hp) * hoverLerp;
        if (Math.abs(targetH - hp) < 0.001) hp = targetH;
        st.hoverProg[i] = hp;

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

        if (hp > 0.001) {
          inner.style.transform = `rotateX(${(-tiltX * hp).toFixed(3)}deg) rotateY(${(-tiltY * hp).toFixed(3)}deg)`;
        } else {
          inner.style.transform = '';
        }
      }

      const continuous = st.slot * TICKS_PER_PROJECT;
      const frac = ((continuous % 1) + 1) % 1;
      const shiftY = (0.5 - frac) * TICK_GAP;
      const mid = (TICK_COUNT - 1) / 2;

      for (let k = 0; k < TICK_COUNT; k++) {
        const tickEl = tickRefs.current[k];
        if (!tickEl) continue;
        const dy = (k - mid) * TICK_GAP + shiftY;
        const dist = Math.min(1, Math.abs(dy) / (mid * TICK_GAP + 4.5));
        const widthRatio = (44 - dist * 28) / 44;
        const tickOpacity = Math.max(0.24, 1 - Math.pow(dist, 1.32) * 0.76);

        tickEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scaleX(${widthRatio.toFixed(4)})`;
        tickEl.style.opacity = tickOpacity.toFixed(3);
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (hidden) return;
      const dt = lastNow ? Math.max(0, Math.min(0.05, (now - lastNow) / 1000)) : 1 / 60;
      lastNow = now;
      renderFrame(dt);
      if (!isMotionIdle()) {
        raf = requestAnimationFrame(tick);
      } else {
        lastNow = 0;
      }
    };

    const ensureRunning = () => {
      if (hidden || raf) return;
      lastNow = 0;
      raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        lastNow = 0;
      } else if (!hidden) {
        ensureRunning();
      }
    };

    renderFrame(0);
    ensureRunning();

    const stepSlot = (delta: number) => {
      const base = st.targetSlot !== null ? st.targetSlot : Math.round(st.slot);
      st.targetSlot = base + delta;
      const idx = ((Math.round(st.targetSlot) % n) + n) % n;
      const proj = projects[idx];
      if (proj) {
        setLiveStatus(`${String(idx + 1).padStart(2, '0')} of ${n}: ${proj.name}, ${projectMeta(proj)}`);
      }
      workAudio.playTick(0.45);
      ensureRunning();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      st.targetSlot = null;
      const primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const clamped = Math.max(-140, Math.min(140, primary));
      st.scrollVel = Math.max(-2.6, Math.min(2.6, st.scrollVel - clamped * 0.0046));
      ensureRunning();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!st.drag) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 5) st.moved = true;
      const deltaSlots = -dy / Math.max(240, ry * Math.sin(STEP_RAD));
      st.slot += deltaSlots;
      const instRadVel = -(deltaSlots * STEP_RAD) * 45;
      st.dragVel = st.dragVel * 0.65 + instRadVel * 0.35;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      ensureRunning();
    };

    const onPointerUp = () => {
      if (!st.drag) return;
      st.drag = false;
      stage.classList.remove('is-dragging');
      if (st.moved) {
        st.scrollVel = Math.max(-2.2, Math.min(2.2, st.dragVel * 0.55));
      }
      st.dragVel = 0;
      ensureRunning();
    };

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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        stepSlot(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSlot(-1);
      } else if (e.key === 'Escape') {
        onExitWheel();
      }
    };

    // Expose a wake hook on the stage element so React event handlers can wake sleeping RAF
    (stage as HTMLDivElement & { __wake?: () => void }).__wake = ensureRunning;

    document.addEventListener('visibilitychange', onVisibility);
    stage.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      stage.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [n, projects, onExitWheel, driftPaused]);

  const wakeStage = () => {
    const s = stageRef.current as (HTMLDivElement & { __wake?: () => void }) | null;
    s?.__wake?.();
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const st = sim.current;
    st.drag = true;
    st.moved = false;
    st.targetSlot = null;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.dragVel = 0;
    stageRef.current?.classList.add('is-dragging');
    wakeStage();
  };

  const snapCardIntoView = (idx: number) => {
    const st = sim.current;
    let diff = (((idx - st.slot) % n) + n) % n;
    if (diff > n / 2) diff -= n;
    st.targetSlot = st.slot + diff;
    st.keyboardFocused = idx;
    setHoveredIdx(idx);
    const proj = projects[idx];
    if (proj) {
      setLiveStatus(`${String(idx + 1).padStart(2, '0')} of ${n}: ${proj.name}, ${projectMeta(proj)}`);
    }
    wakeStage();
  };

  const activeIdx = hoveredIdx ?? focusedIdx;
  const activeProject = projects[activeIdx] ?? projects[0];

  return (
    <div className="v2-wk">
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
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  sim.current.hovered = i;
                  setHoveredIdx(i);
                  workAudio.playHover();
                  wakeStage();
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  if (sim.current.hovered === i) {
                    sim.current.hovered = -1;
                    setHoveredIdx(null);
                    wakeStage();
                  }
                }}
                onFocus={() => snapCardIntoView(i)}
                onBlur={() => {
                  if (sim.current.keyboardFocused === i) {
                    sim.current.keyboardFocused = -1;
                    setHoveredIdx(null);
                    wakeStage();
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
                        sizes="(max-width: 1100px) 36vw, 440px"
                        className="v2-wk-card-img"
                        priority={i < 3}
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

      {/* Screen-reader announcements only on explicit keyboard stepping/focus */}
      <span className="v2-sr-only" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </span>

      {/* Left-edge ruler dial + frosted active project pill */}
      <div className="v2-wk-dial is-in">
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
        <div className="v2-wk-active-card">
          <span className="v2-wk-active-meta">
            {String(activeIdx + 1).padStart(2, '0')} / {String(n).padStart(2, '0')} · {projectMeta(activeProject)}
          </span>
          <span key={activeProject.slug} className="v2-wk-active-title">
            {activeProject.name}
          </span>
        </div>
      </div>

      {/* Right-edge wheel controls: Pause/Play drift + Sound toggle */}
      <div className="v2-wk-controls">
        <button
          type="button"
          className="v2-wk-control"
          aria-pressed={driftPaused}
          onClick={() => setDriftPaused((p) => !p)}
          data-cursor="hover"
        >
          {driftPaused ? 'RESUME DRIFT' : 'PAUSE DRIFT'}
        </button>
        <button
          type="button"
          className="v2-wk-control"
          aria-pressed={soundOn}
          onClick={handleToggleSound}
          data-cursor="hover"
        >
          <SoundIcon active={soundOn} />
          <span>{soundOn ? 'SOUND ON' : 'SOUND OFF'}</span>
        </button>
      </div>

      <span className="v2-wk-scroll is-in" aria-hidden="true">
        Scroll · Drag · Arrow keys · Hover to pause
      </span>
    </div>
  );
}
