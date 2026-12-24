"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const THEME_KEY = 'thv-theme';

type Theme = 'dark' | 'light';

const INK_MS = 640;  // ink spreading until it covers the page
const SWAP_MS = 60;  // hover transitions stay suspended this long after swap
const MAX_DPR = 2;   // crisp film grain on high-DPI displays
const MAX_KEEP = 24; // artwork rects the ink leaves untouched

/**
 * Theme dial with a lazy-initialized WebGL ink-blot dissolve.
 *
 * The WebGL canvas is only mounted and compiled on the first toggle click,
 * avoiding a permanent 2x DPR GPU framebuffer on initial page load. Artwork
 * rects are measured once per toggle (refreshed only if the user scrolls
 * mid-transition) instead of polling layout every frame.
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uP; uniform vec2 uO; uniform float uSeed; uniform float uT;
uniform vec4 uKeep[24]; uniform float uRad[24]; uniform int uN;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes; float asp = uRes.x / uRes.y;
  vec2 q = vec2(uv.x * asp, uv.y);
  float blots = smoothstep(0.28, 0.72, fbm(q * 2.4 + uSeed + vec2(0.0, uT * 0.15)));
  float smoke = fbm(q * 9.0 - uSeed + uT * 0.4);
  float near  = 1.0 - clamp(distance(q, vec2(uO.x * asp, uO.y)) / (asp * 1.15), 0.0, 1.0);
  float field = blots * 0.8 + near * 0.22 + (smoke - 0.5) * 0.12;
  float th = mix(1.06, -0.08, uP);
  float e = smoothstep(th - 0.06, th + 0.06, field);
  float g = hash(px + fract(uT * 7.31) * 913.0);
  float band = e * (1.0 - e) * 4.0;
  float grain = 0.08 * (1.0 - smoothstep(0.8, 1.0, uP));
  float ink = clamp(e + (g - 0.5) * (band * 1.1 + grain), 0.0, 1.0);
  for (int i = 0; i < 24; i++){
    if (i >= uN) break;
    vec4 r = uKeep[i]; float rad = uRad[i];
    vec2 c = r.xy + r.zw * 0.5;
    vec2 d = abs(px - c) - r.zw * 0.5 + rad;
    float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - rad;
    ink *= step(0.0, sd);
  }
  gl_FragColor = vec4(ink, ink, ink, ink);
}`;

type U = WebGLUniformLocation | null;
type Ink = { gl: WebGLRenderingContext; uP: U; uO: U; uSeed: U; uRes: U; uT: U; uKeep: U; uRad: U; uN: U };
type Art = { frame: Element; inner: Element; bl: number; bt: number; br: number; bb: number; rad: number };

function artworkFrames(): Art[] {
  const out: Art[] = [];
  const seen = new Set<Element>();
  const nodes = document.querySelectorAll('img, video, picture, canvas:not(.v2-ink), [data-ink-keep], [style*="gradient"]');
  nodes.forEach((n) => {
    const el = n as HTMLElement;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    let frame: Element = n;
    let p: Element | null = n.parentElement;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflow === 'hidden' || cs.overflow === 'clip' || cs.overflowX === 'hidden') {
        frame = p;
        break;
      }
    }
    if (seen.has(frame)) return;
    seen.add(frame);
    const cs = getComputedStyle(frame);
    out.push({
      frame,
      inner: n,
      bl: parseFloat(cs.borderLeftWidth) || 0,
      bt: parseFloat(cs.borderTopWidth) || 0,
      br: parseFloat(cs.borderRightWidth) || 0,
      bb: parseFloat(cs.borderBottomWidth) || 0,
      rad: parseFloat(cs.borderTopLeftRadius) || 0,
    });
  });
  return out;
}

function artworkRects(frames: Art[], dpr: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: { x: number; y: number; w: number; h: number; r: number; a: number }[] = [];
  for (const { frame, inner, bl, bt, br, bb, rad } of frames) {
    const ir = inner.getBoundingClientRect();
    const fr = frame === inner ? ir : frame.getBoundingClientRect();
    const l = Math.max(0, ir.left, fr.left + bl);
    const t = Math.max(0, ir.top, fr.top + bt);
    const r = Math.min(vw, ir.right, fr.right - br);
    const b = Math.min(vh, ir.bottom, fr.bottom - bb);
    if (r - l < 8 || b - t < 8) continue;
    const x0 = Math.round(l * dpr);
    const x1 = Math.round(r * dpr);
    const y0 = Math.round((vh - b) * dpr);
    const y1 = Math.round((vh - t) * dpr);
    out.push({
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      r: Math.min(rad * dpr, (x1 - x0) / 2, (y1 - y0) / 2),
      a: (r - l) * (b - t),
    });
  }
  return out.sort((p, q) => q.a - p.a).slice(0, MAX_KEEP);
}

const ease = (t: number) => t * t * (3 - 2 * t);

function initInk(c: HTMLCanvasElement): Ink | null {
  const gl = c.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  return {
    gl,
    uP: gl.getUniformLocation(prog, 'uP'),
    uO: gl.getUniformLocation(prog, 'uO'),
    uSeed: gl.getUniformLocation(prog, 'uSeed'),
    uRes: gl.getUniformLocation(prog, 'uRes'),
    uT: gl.getUniformLocation(prog, 'uT'),
    uKeep: gl.getUniformLocation(prog, 'uKeep'),
    uRad: gl.getUniformLocation(prog, 'uRad'),
    uN: gl.getUniformLocation(prog, 'uN'),
  };
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark');
  const [canvasReady, setCanvasReady] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const running = useRef(false);
  const rafRef = useRef(0);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ink = useRef<Ink | null>(null);
  const pendingTheme = useRef<Theme | null>(null);

  useEffect(() => {
    setHost(document.body);
    const current = document.documentElement.getAttribute('data-theme');
    setTheme(current === 'light' ? 'light' : 'dark');
    return () => {
      cancelAnimationFrame(rafRef.current);
      const gl = ink.current?.gl;
      if (gl) {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        ink.current = null;
      }
    };
  }, []);

  const apply = useCallback((next: Theme) => {
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    setTheme(next);
  }, []);

  const swap = useCallback(
    (next: Theme) => {
      const root = document.documentElement;
      root.classList.add('is-morphing');
      apply(next);
      window.setTimeout(() => root.classList.remove('is-morphing'), SWAP_MS);
    },
    [apply],
  );

  const runInk = useCallback(
    (next: Theme) => {
      const c = canvasRef.current;
      const btn = btnRef.current;
      if (!c) {
        swap(next);
        return;
      }
      if (!ink.current) {
        ink.current = initInk(c);
      }
      const k = ink.current;
      if (!k) {
        swap(next);
        return;
      }

      running.current = true;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      c.width = Math.max(2, Math.ceil(window.innerWidth * dpr));
      c.height = Math.max(2, Math.ceil(window.innerHeight * dpr));
      k.gl.viewport(0, 0, c.width, c.height);
      k.gl.uniform2f(k.uRes, c.width, c.height);

      if (btn) {
        btn.classList.remove('is-spun', 'to-light', 'to-dark');
        requestAnimationFrame(() => {
          btn.classList.add('is-spun', next === 'light' ? 'to-light' : 'to-dark');
        });
      }

      const r = btn?.getBoundingClientRect();
      k.gl.uniform2f(
        k.uO,
        r ? (r.left + r.width / 2) / window.innerWidth : 1,
        r ? 1 - (r.top + r.height / 2) / window.innerHeight : 1,
      );
      k.gl.uniform1f(k.uSeed, Math.random() * 100);

      const frames = artworkFrames();
      const rects = new Float32Array(MAX_KEEP * 4);
      const rads = new Float32Array(MAX_KEEP);
      let dirty = true;
      const onScroll = () => {
        dirty = true;
      };
      window.addEventListener('scroll', onScroll, { passive: true });

      const syncMask = () => {
        if (!dirty) return;
        dirty = false;
        const keep = artworkRects(frames, dpr);
        rects.fill(0);
        rads.fill(0);
        keep.forEach((box, i) => {
          rects.set([box.x, box.y, box.w, box.h], i * 4);
          rads[i] = box.r;
        });
        k.gl.uniform4fv(k.uKeep, rects);
        k.gl.uniform1fv(k.uRad, rads);
        k.gl.uniform1i(k.uN, keep.length);
      };

      const draw = (p: number, time: number) => {
        k.gl.uniform1f(k.uP, p);
        k.gl.uniform1f(k.uT, time);
        k.gl.clearColor(0, 0, 0, 0);
        k.gl.clear(k.gl.COLOR_BUFFER_BIT);
        k.gl.drawArrays(k.gl.TRIANGLES, 0, 3);
      };

      syncMask();
      draw(0, 0);
      c.style.display = 'block';

      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / INK_MS);
        syncMask();
        draw(ease(t), (now - start) / 1000);
        if (t < 1) {
          rafRef.current = requestAnimationFrame(frame);
          return;
        }
        window.removeEventListener('scroll', onScroll);
        swap(next);
        c.style.display = 'none';
        btn?.classList.remove('to-light', 'to-dark', 'is-spun');
        running.current = false;
      };
      rafRef.current = requestAnimationFrame(frame);
    },
    [swap],
  );

  // When canvas mounts lazily on first click, kick off the queued transition immediately
  useEffect(() => {
    if (!canvasReady || !pendingTheme.current) return;
    const next = pendingTheme.current;
    pendingTheme.current = null;
    runInk(next);
  }, [canvasReady, runInk]);

  const toggle = useCallback(() => {
    if (running.current) return;
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !host) {
      swap(next);
      return;
    }
    if (!canvasReady) {
      pendingTheme.current = next;
      setCanvasReady(true);
      return;
    }
    runInk(next);
  }, [canvasReady, host, runInk, swap, theme]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="v2-dial"
        onClick={toggle}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-pressed={theme === 'light'}
        title="Switch theme"
        data-cursor="hover"
      >
        <span className="v2-dial-disc" aria-hidden="true" />
        <span className="v2-dial-ring" aria-hidden="true" />
      </button>

      {host &&
        canvasReady &&
        createPortal(<canvas className="v2-ink" ref={canvasRef} aria-hidden="true" />, host)}
    </>
  );
}
