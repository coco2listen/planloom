import { Link, useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

export interface NavItemConfig {
  key: string;
  to: '/day' | '/goals' | '/tasks' | '/schedule' | '/rules' | '/stats';
  label: string;
  shortLabel?: string;
  search?: Record<string, never>;
  Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

interface LiquidGlassNavProps {
  items: NavItemConfig[];
  activeKey: string;
  compact: boolean;
}

const PAD_X = 16;
const PAD_Y = 12;

const VS_SRC = `#version 300 es
  const vec2 POS[3] = vec2[3](vec2(-1.0,-1.0), vec2(3.0,-1.0), vec2(-1.0,3.0));
  out vec2 v_uv;
  void main() { vec2 p = POS[gl_VertexID]; v_uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS_SRC = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 outColor;
  uniform sampler2D u_tex;
  uniform vec2 u_res;
  uniform vec2 u_center;
  uniform vec2 u_halfSize;
  uniform float u_vel;
  uniform float u_scale;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }
  vec2 gradCapsule(vec2 p, float halfLen) {
    vec2 q = p;
    q.x -= clamp(q.x, -halfLen, halfLen);
    float len = length(q);
    return len > 1e-4 ? (q / len) : vec2(0.0, 1.0);
  }
  vec3 sampleWithAura(vec2 uv) {
    vec3 base = texture(u_tex, uv).rgb;
    vec2 px = uv * u_res;
    vec2 rel = (px - u_center) / vec2(u_halfSize.x * 1.75, u_halfSize.y * 2.2);
    float aura = exp(-dot(rel, rel) * 1.25);
    vec3 lavTint = mix(vec3(0.79, 0.72, 0.94), vec3(0.925, 0.898, 0.980), 0.55);
    float lum = dot(base, vec3(0.299, 0.587, 0.114));
    return mix(base, mix(base, lavTint, 0.36), aura * smoothstep(0.18, 0.85, lum));
  }
  void main() {
    vec2 px = v_uv * u_res;
    vec2 p = px - u_center;
    float r = min(u_halfSize.x, u_halfSize.y);
    float halfLen = max(0.0, u_halfSize.x - r);
    float d = sdRoundedBox(p, u_halfSize, r);

    vec4 baseTex = texture(u_tex, v_uv);
    vec3 bg = sampleWithAura(v_uv);

    float speedAmt = clamp(abs(u_vel), 0.0, 1.0);
    vec2 shadowShift = vec2(1.0, -5.0 - speedAmt * 3.0) * u_scale;
    float dShadow = sdRoundedBox(p - shadowShift, u_halfSize * vec2(0.97, 0.94), r * 0.94);
    float softShadow = 1.0 - smoothstep(-3.0 * u_scale, (15.0 + speedAmt * 6.0) * u_scale, dShadow);
    float contactShadow = 1.0 - smoothstep(-1.0 * u_scale, 5.0 * u_scale, dShadow + 1.5 * u_scale);
    vec3 shadowedBg = mix(bg, bg * vec3(0.84, 0.82, 0.91), softShadow * 0.32 + contactShadow * 0.14);

    float aa = 1.05 * u_scale;
    float inside = 1.0 - smoothstep(-aa, aa, d);
    if (inside <= 0.001) {
      outColor = vec4(shadowedBg, baseTex.a);
      return;
    }

    vec2 grad = gradCapsule(p, halfLen);
    float bezelW = r * 0.42;
    float edgeT = clamp(1.0 + d / bezelW, 0.0, 1.0);

    float rimProfile = pow(edgeT, 2.35);
    vec2 rimRefract = -grad * rimProfile * (5.5 * u_scale) / u_res;
    vec2 coreMag = -p * 0.022 / u_res;
    vec2 baseDisp = rimRefract + coreMag;

    vec2 uvR = clamp(v_uv + baseDisp * 1.12, 0.001, 0.999);
    vec2 uvG = clamp(v_uv + baseDisp * 1.00, 0.001, 0.999);
    vec2 uvB = clamp(v_uv + baseDisp * 0.88, 0.001, 0.999);

    vec3 refracted;
    refracted.r = sampleWithAura(uvR).r;
    refracted.g = sampleWithAura(uvG).g;
    refracted.b = sampleWithAura(uvB).b;

    vec3 glass = mix(refracted, refracted * vec3(0.97, 0.95, 1.02) + vec3(0.035, 0.025, 0.075), 0.32);
    vec2 normP = p / max(u_halfSize, vec2(1.0));
    float topSheen = smoothstep(0.85, -0.55, normP.x * 0.35 - normP.y * 0.95) * (1.0 - edgeT * 0.45);
    glass = mix(glass, vec3(1.0), topSheen * 0.22);

    float rimBand = pow(edgeT, 3.0);
    vec2 dirA = normalize(vec2(-0.60, 0.80));
    vec2 dirB = normalize(vec2( 0.60, -0.80));
    float fresnelA = pow(max(0.0, dot(grad, dirA)), 1.45) * rimBand;
    float fresnelB = pow(max(0.0, dot(grad, dirB)), 1.75) * rimBand;

    glass = mix(glass, vec3(0.995, 0.99, 1.0), clamp(fresnelA * 0.92, 0.0, 1.0));
    glass += vec3(0.60, 0.48, 0.84) * fresnelB * 0.42;

    float strokeBand = smoothstep(0.88, 0.99, edgeT);
    float lightBias = clamp(dot(grad, dirA) * 0.5 + 0.5, 0.0, 1.0);
    vec3 contourCol = mix(vec3(0.76, 0.69, 0.89), vec3(1.0), lightBias);
    glass = mix(glass, contourCol, strokeBand * 0.62);

    outColor = vec4(mix(shadowedBg, clamp(glass, 0.0, 1.0), inside), 1.0);
  }`;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function dampFactor(k: number, dt: number) {
  return 1 - Math.exp(-k * Math.min(dt, 0.05));
}
function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function LiquidGlassNav({ items, activeKey, compact }: LiquidGlassNavProps) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  const [webglReady, setWebglReady] = useState(true);

  const activeIdx = items.findIndex(item => item.key === activeKey);

  const engineRef = useRef<{
    gl: WebGL2RenderingContext | null;
    program: WebGLProgram | null;
    vao: WebGLVertexArrayObject | null;
    bgTex: WebGLTexture | null;
    uTex: WebGLUniformLocation | null;
    uRes: WebGLUniformLocation | null;
    uCenter: WebGLUniformLocation | null;
    uHalfSize: WebGLUniformLocation | null;
    uVel: WebGLUniformLocation | null;
    uScale: WebGLUniformLocation | null;
    cW: number;
    cH: number;
    dpr: number;
    segRects: { cx: number; w: number }[];
    curX: number;
    curW: number;
    targetX: number;
    targetW: number;
    curVel: number;
    dragging: boolean;
    dragMoved: boolean;
    downX: number;
    rafId: number;
    lastMs: number;
    activeIdx: number;
    buildTexture: () => void;
    wake: () => void;
  } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const fallbackMode = reducedMotion || !webglReady || activeIdx < 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) {
      setWebglReady(false);
      return;
    }

    function compile(type: number, src: string) {
      if (!gl) return null;
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    }

    const vs = compile(gl.VERTEX_SHADER, VS_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setWebglReady(false);
      return;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setWebglReady(false);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setWebglReady(false);
      return;
    }

    const vao = gl.createVertexArray();
    const state = {
      gl,
      program,
      vao,
      bgTex: null as WebGLTexture | null,
      uTex: gl.getUniformLocation(program, 'u_tex'),
      uRes: gl.getUniformLocation(program, 'u_res'),
      uCenter: gl.getUniformLocation(program, 'u_center'),
      uHalfSize: gl.getUniformLocation(program, 'u_halfSize'),
      uVel: gl.getUniformLocation(program, 'u_vel'),
      uScale: gl.getUniformLocation(program, 'u_scale'),
      cW: 2,
      cH: 2,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      segRects: [] as { cx: number; w: number }[],
      curX: 0,
      curW: 60,
      targetX: 0,
      targetW: 60,
      curVel: 0,
      dragging: false,
      dragMoved: false,
      downX: 0,
      rafId: 0,
      lastMs: 0,
      activeIdx,
      buildTexture: () => {},
      wake: () => {},
    };

    function drawFrame() {
      if (!state.gl || !state.program || !state.bgTex) return;
      const absV = clamp(Math.abs(state.curVel), 0, 1);
      const halfW = (state.curW * 0.5) * (1.0 + 0.20 * absV);
      const halfH = (17.5 * state.dpr) * (1.0 - 0.05 * absV);
      state.gl.useProgram(state.program);
      state.gl.bindVertexArray(state.vao);
      state.gl.activeTexture(state.gl.TEXTURE0);
      state.gl.bindTexture(state.gl.TEXTURE_2D, state.bgTex);
      state.gl.uniform1i(state.uTex, 0);
      state.gl.uniform2f(state.uRes, state.cW, state.cH);
      state.gl.uniform2f(state.uCenter, state.curX, state.cH * 0.5);
      state.gl.uniform2f(state.uHalfSize, halfW, halfH);
      state.gl.uniform1f(state.uVel, state.curVel);
      state.gl.uniform1f(state.uScale, state.dpr);
      state.gl.drawArrays(state.gl.TRIANGLES, 0, 3);
    }

    function step(now: number) {
      const dt = Math.min(0.05, Math.max(0.001, (now - state.lastMs) / 1000));
      state.lastMs = now;
      const prev = state.curX;
      state.curX = lerp(state.curX, state.targetX, dampFactor(14.5, dt));
      state.curW = lerp(state.curW, state.targetW, dampFactor(14.5, dt));
      const instVel = clamp(((state.curX - prev) / Math.max(dt, 0.004)) / (420 * state.dpr), -1, 1);
      state.curVel = lerp(state.curVel, instVel, dampFactor(16.0, dt));
      drawFrame();

      if (
        state.dragging ||
        Math.abs(state.curX - state.targetX) > 0.25 ||
        Math.abs(state.curW - state.targetW) > 0.25 ||
        Math.abs(state.curVel) > 0.004
      ) {
        state.rafId = requestAnimationFrame(step);
      } else {
        state.curX = state.targetX;
        state.curW = state.targetW;
        state.curVel = 0;
        drawFrame();
        state.rafId = 0;
      }
    }

    state.wake = () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        state.curX = state.targetX;
        state.curW = state.targetW;
        state.curVel = 0;
        drawFrame();
        return;
      }
      if (!state.rafId) {
        state.lastMs = performance.now();
        state.rafId = requestAnimationFrame(step);
      }
    };

    state.buildTexture = () => {
      const wRect = wrap.getBoundingClientRect();
      if (wRect.width < 10 || wRect.height < 10) return;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.cW = Math.round((wRect.width + PAD_X * 2) * state.dpr);
      state.cH = Math.round((wRect.height + PAD_Y * 2) * state.dpr);
      canvas.width = state.cW;
      canvas.height = state.cH;

      state.segRects = linkRefs.current.map((el) => {
        if (!el) return { cx: state.cW * 0.5, w: 60 * state.dpr };
        const r = el.getBoundingClientRect();
        return {
          cx: (r.left - wRect.left + r.width * 0.5 + PAD_X) * state.dpr,
          w: r.width * state.dpr,
        };
      });

      const off = document.createElement('canvas');
      off.width = state.cW;
      off.height = state.cH;
      const ctx = off.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, state.cW, state.cH);
      const tx = PAD_X * state.dpr;
      const ty = PAD_Y * state.dpr;
      const tw = wRect.width * state.dpr;
      const th = wRect.height * state.dpr;
      drawRoundedRect(ctx, tx, ty, tw, th, th * 0.5);
      ctx.fillStyle = '#F1EFEA';
      ctx.fill();
      ctx.lineWidth = Math.max(1, state.dpr);
      ctx.strokeStyle = '#E5E8E7';
      ctx.stroke();

      ctx.font = `600 ${Math.round(13.5 * state.dpr)}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
      ctx.fillStyle = '#2B2436';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cy = (PAD_Y + wRect.height * 0.5) * state.dpr;

      linkRefs.current.forEach((el, idx) => {
        if (!el || !state.segRects[idx]) return;
        const text = el.dataset.displayLabel || el.textContent?.trim() || '';
        ctx.fillText(text, state.segRects[idx].cx, cy);
      });

      if (state.gl && state.program) {
        state.gl.viewport(0, 0, state.cW, state.cH);
        if (state.bgTex) state.gl.deleteTexture(state.bgTex);
        const tex = state.gl.createTexture();
        state.bgTex = tex;
        state.gl.bindTexture(state.gl.TEXTURE_2D, tex);
        state.gl.pixelStorei(state.gl.UNPACK_FLIP_Y_WEBGL, true);
        state.gl.texParameteri(state.gl.TEXTURE_2D, state.gl.TEXTURE_WRAP_S, state.gl.CLAMP_TO_EDGE);
        state.gl.texParameteri(state.gl.TEXTURE_2D, state.gl.TEXTURE_WRAP_T, state.gl.CLAMP_TO_EDGE);
        state.gl.texParameteri(state.gl.TEXTURE_2D, state.gl.TEXTURE_MIN_FILTER, state.gl.LINEAR);
        state.gl.texParameteri(state.gl.TEXTURE_2D, state.gl.TEXTURE_MAG_FILTER, state.gl.LINEAR);
        state.gl.texImage2D(state.gl.TEXTURE_2D, 0, state.gl.RGBA, state.gl.RGBA, state.gl.UNSIGNED_BYTE, off);
      }

      const activeRect = state.segRects[state.activeIdx];
      if (activeRect) {
        state.targetX = activeRect.cx;
        state.targetW = activeRect.w;
        if (state.curX === 0) {
          state.curX = state.targetX;
          state.curW = state.targetW;
        }
      }
      drawFrame();
    };

    engineRef.current = state;
    state.buildTexture();

    const ro = new ResizeObserver(() => state.buildTexture());
    ro.observe(wrap);

    return () => {
      ro.disconnect();
      if (state.rafId) cancelAnimationFrame(state.rafId);
      if (state.bgTex) gl.deleteTexture(state.bgTex);
      if (state.program) gl.deleteProgram(state.program);
      if (state.vao) gl.deleteVertexArray(state.vao);
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.activeIdx = activeIdx;
    engine.buildTexture();
    const target = engine.segRects[activeIdx];
    if (target) {
      engine.targetX = target.cx;
      engine.targetW = target.w;
      engine.wake();
    }
  }, [activeIdx, compact, items]);

  function findNearestIndex(clientX: number) {
    const engine = engineRef.current;
    const wrap = wrapRef.current;
    if (!engine || !wrap || engine.segRects.length === 0) return activeIdx;
    const wRect = wrap.getBoundingClientRect();
    const px = (clientX - wRect.left + PAD_X) * engine.dpr;
    let best = 0;
    let bestDist = Infinity;
    engine.segRects.forEach((seg, idx) => {
      const dist = Math.abs(px - seg.cx);
      if (dist < bestDist) {
        bestDist = dist;
        best = idx;
      }
    });
    return best;
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (fallbackMode || e.button !== 0) return;
    const engine = engineRef.current;
    if (!engine || engine.segRects.length === 0) return;
    engine.dragging = true;
    engine.dragMoved = false;
    engine.downX = e.clientX;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const engine = engineRef.current;
    const wrap = wrapRef.current;
    if (!engine || !wrap || !engine.dragging) return;
    if (Math.abs(e.clientX - engine.downX) > 6) {
      if (!engine.dragMoved) {
        engine.dragMoved = true;
        wrap.setPointerCapture(e.pointerId);
      }
      const wRect = wrap.getBoundingClientRect();
      const px = (e.clientX - wRect.left + PAD_X) * engine.dpr;
      const minX = engine.segRects[0].cx;
      const maxX = engine.segRects[engine.segRects.length - 1].cx;
      engine.targetX = clamp(px, minX, maxX);
      const near = findNearestIndex(e.clientX);
      engine.targetW = engine.segRects[near].w;
      engine.wake();
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const engine = engineRef.current;
    if (!engine || !engine.dragging) return;
    const wasDrag = engine.dragMoved;
    engine.dragging = false;
    engine.dragMoved = false;
    if (wasDrag) {
      const idx = findNearestIndex(e.clientX);
      const chosen = items[idx];
      if (chosen) {
        engine.activeIdx = idx;
        if (engine.segRects[idx]) {
          engine.targetX = engine.segRects[idx].cx;
          engine.targetW = engine.segRects[idx].w;
          engine.wake();
        }
        void router.navigate({ to: chosen.to, search: chosen.search ?? {} });
      }
    }
  }

  function handlePointerCancel() {
    const engine = engineRef.current;
    if (!engine || !engine.dragging) return;
    engine.dragging = false;
    engine.dragMoved = false;
    const seg = engine.segRects[engine.activeIdx];
    if (seg) {
      engine.targetX = seg.cx;
      engine.targetW = seg.w;
      engine.wake();
    }
  }

  return (
    <div
      ref={wrapRef}
      className={`gl-nav-wrap${fallbackMode ? ' fallback-mode' : ''}`}
      data-motion-engine={fallbackMode ? 'css-fallback' : 'webgl2'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) handlePointerCancel();
      }}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <canvas ref={canvasRef} className="gl-nav-canvas" aria-hidden="true" />
      <nav className="gl-nav-dom" aria-label="主导航">
        {items.map((item, idx) => {
          const displayLabel = compact && item.shortLabel ? item.shortLabel : item.label;
          const isCurrent = item.key === activeKey;
          return (
            <Link
              key={item.key}
              ref={(el: HTMLAnchorElement | null) => {
                linkRefs.current[idx] = el;
              }}
              to={item.to}
              search={item.search ?? {}}
              title={item.label}
              aria-label={item.label}
              aria-current={isCurrent ? 'page' : undefined}
              activeOptions={{ exact: false, includeSearch: false }}
              className="gl-nav-link"
              data-display-label={displayLabel}
              onClick={(e: React.MouseEvent) => {
                if (engineRef.current?.dragMoved) {
                  e.preventDefault();
                }
              }}
            >
              <span className="gl-nav-link-text">{displayLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
