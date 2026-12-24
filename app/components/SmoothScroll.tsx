"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

interface SmoothScrollApi {
  scrollTo: (target: string) => void;
  stop: () => void;
  start: () => void;
}

const SmoothScrollContext = createContext<SmoothScrollApi>({
  scrollTo: () => {},
  stop: () => {},
  start: () => {},
});

export const useSmoothScroll = () => useContext(SmoothScrollContext);

/**
 * App-level smooth-scroll provider.
 * Skips Lenis entirely under `prefers-reduced-motion: reduce` (including live
 * system preference changes) so zero rAF ticker overhead runs when disabled.
 */
export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let tick: ((time: number) => void) | null = null;

    const teardown = () => {
      if (tick) {
        gsap.ticker.remove(tick);
        tick = null;
      }
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };

    const setup = () => {
      teardown();
      if (mq.matches) return;

      const lenis = new Lenis({
        lerp: 0.11,
        smoothWheel: true,
        touchMultiplier: 1.4,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ScrollTrigger.update);
      tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };

    setup();
    mq.addEventListener('change', setup);

    return () => {
      mq.removeEventListener('change', setup);
      teardown();
    };
  }, []);

  const scrollTo = useCallback((target: string) => {
    const el = document.querySelector(target) as HTMLElement | null;
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.0 });
    } else {
      el.scrollIntoView({ behavior: 'auto' });
    }
  }, []);

  const stop = useCallback(() => lenisRef.current?.stop(), []);
  const start = useCallback(() => lenisRef.current?.start(), []);

  return (
    <SmoothScrollContext.Provider value={{ scrollTo, stop, start }}>
      {children}
    </SmoothScrollContext.Provider>
  );
}
