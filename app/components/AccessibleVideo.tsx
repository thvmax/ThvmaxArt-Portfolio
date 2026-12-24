"use client";

import { useEffect, useRef, useState } from 'react';

interface Props {
  src: string;
  poster?: string;
  className?: string;
  ariaLabel: string;
}

/**
 * Accessible looping showcase video (WCAG 2.2.2 Level A compliant):
 * - Ships with `poster` + `preload="metadata"` so initial load doesn't block on 6MB+ MP4
 * - Automatically stays paused when `prefers-reduced-motion: reduce` is enabled
 * - Pauses automatically when scrolled out of view to save battery/GPU
 * - Exposes a high-contrast 44x44+ Pause / Play control
 */
export default function AccessibleVideo({ src, poster, className = '', ariaLabel }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const userPausedRef = useRef(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      userPausedRef.current = true;
      v.pause();
      setPaused(true);
    }

    const onReducedChange = () => {
      if (mq.matches) {
        userPausedRef.current = true;
        v.pause();
        setPaused(true);
      }
    };
    mq.addEventListener('change', onReducedChange);

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && !userPausedRef.current && !mq.matches) {
          v.play().then(() => setPaused(false)).catch(() => setPaused(true));
        } else {
          v.pause();
        }
      },
      { threshold: 0.15 },
    );

    io.observe(v);
    return () => {
      mq.removeEventListener('change', onReducedChange);
      io.disconnect();
    };
  }, []);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      userPausedRef.current = false;
      v.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      userPausedRef.current = true;
      v.pause();
      setPaused(true);
    }
  };

  return (
    <>
      <video
        ref={videoRef}
        className={className}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={ariaLabel}
      />
      <button
        type="button"
        className="v2-video-toggle"
        onClick={toggle}
        aria-pressed={paused}
        aria-label={paused ? `Play ${ariaLabel}` : `Pause ${ariaLabel}`}
        data-cursor="hover"
      >
        <span className="v2-video-toggle-icon" aria-hidden="true">
          {paused ? (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M2.5 1.5L10.5 6L2.5 10.5V1.5Z" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <rect x="2" y="1.5" width="3" height="9" rx="0.5" />
              <rect x="7" y="1.5" width="3" height="9" rx="0.5" />
            </svg>
          )}
        </span>
        <span>{paused ? 'PLAY' : 'PAUSE'}</span>
      </button>
    </>
  );
}
