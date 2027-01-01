'use client';

import { forwardRef, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  clamp,
  prepareLogo,
  readLogo,
  type BadgeBackground,
  type BadgeFinish,
  type BadgeJob,
  type BadgeMaterial,
  type PreparedLogo,
} from '../enamel-badge/enamel-material';
import { createChain, type Chain, type Mat3, type Vec3 } from './chain-physics';
import { buildPlate, type Plate } from './chain-plate';
import { drawTiles, multiply, uploadBadge, type Scene, type SceneTile } from './chain-studio';

export interface BallChainBadgeSettings extends BadgeMaterial {
  background: BadgeBackground;
  /** Metal of the ball chain. "match" repeats the metal of the badge. */
  chain: BadgeFinish | 'match';
  /** Bead diameter relative to the logo, in percent. */
  beadSize: number;
  /**
   * Opening of the hanging chain, in degrees. 0 keeps the two strands side by
   * side, higher values open them into a V.
   */
  spread: number;
  /** Slide the ring along the top edge, in percent of the logo. */
  holeOffset: number;
  /** Hang the badge from the chain, or hold the badge and let the chain fall. */
  hold: 'chain' | 'badge';
  /** 1 is the natural pace. Lower values fall in slow motion. */
  gravity: number;
  /** Size of the badge relative to the shortest side of the frame. */
  size: number;
  /** Turn the held badge in its own plane. A hanging badge obeys gravity. */
  rotation: number;
  depth: number;
  tilt: number;
  yaw: number;
  interactive: boolean;
  /** Drag gesture on a held badge. */
  dragMode: 'orbit' | 'spin';
  shadow: boolean;
}

export const ballChainBadgeDefaults: BallChainBadgeSettings = {
  variant: 'enamel',
  background: 'auto',
  finish: 'gold',
  chain: 'match',
  beadSize: 6.4,
  spread: 0,
  holeOffset: 0,
  hold: 'chain',
  gravity: 1,
  size: 0.62,
  backing: '#101012',
  padding: 0,
  rim: 1.8,
  seams: true,
  gloss: 0.8,
  rotation: 0,
  depth: 6,
  tilt: 0,
  yaw: -24,
  interactive: true,
  dragMode: 'orbit',
  shadow: true,
};

export interface BallChainBadgeHandle {
  canvas: HTMLCanvasElement;
  /** Transparent high-resolution copy of the current pose. */
  capture: (longEdge?: number) => HTMLCanvasElement;
  /** Let go of the chain. A new one falls into place. */
  drop: () => void;
}

export interface BallChainBadgeProps extends Partial<BallChainBadgeSettings> {
  logo: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  onLogoError?: () => void;
  /** Report the final 3D angles once per drag, without re-rendering React on every move. */
  onViewChange?: (view: Pick<BallChainBadgeSettings, 'yaw' | 'tilt' | 'rotation'>) => void;
  /** Called after the first paint of every logo. */
  onReady?: (handle: BallChainBadgeHandle) => void;
}

// Units per second squared, for a logo of 100 units.
const earth = 1400;
const loop = 28;

let nextId = 0;
let worker: Worker | undefined;
const waiting = new Map<number, (result?: PreparedLogo) => void>();
// Preparing a distance field is CPU-bound, so all badges share one worker.
function prepareInWorker(job: BadgeJob, done: (result?: PreparedLogo) => void) {
  if (!worker) {
    worker = new Worker(new URL('../enamel-badge/enamel-worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = ({ data }) => {
      const callback = waiting.get(data.id);
      forget(data.id);
      callback?.(data.result);
    };
    worker.onerror = worker.onmessageerror = () => {
      const callbacks = [...waiting.values()];
      waiting.clear();
      worker?.terminate();
      worker = undefined;
      for (const callback of callbacks) callback();
    };
  }
  waiting.set(job.id, done);
  worker.postMessage(job, [job.pixels.data.buffer]);
}
function forget(id: number) {
  waiting.delete(id);
  if (waiting.size) return;
  worker?.terminate();
  worker = undefined;
}

function wrapAngle(angle: number) {
  return angle - 360 * Math.floor((angle + 180) / 360);
}

const radians = Math.PI / 180;
/** The viewer walks around a hanging badge, so the chain stays vertical. */
function orbitView(yaw: number, tilt: number): Mat3 {
  const cy = Math.cos(yaw * radians),
    sy = Math.sin(yaw * radians),
    cp = Math.cos(tilt * radians),
    sp = Math.sin(tilt * radians);
  return new Float64Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
}
/** A held badge turns in front of the viewer, and gravity stays on screen. */
function heldPose(yaw: number, tilt: number, rotation: number): Mat3 {
  const cy = Math.cos(yaw * radians),
    sy = Math.sin(yaw * radians),
    cp = Math.cos(tilt * radians),
    sp = Math.sin(tilt * radians),
    cr = Math.cos(rotation * radians),
    sr = Math.sin(rotation * radians);
  return multiply(
    [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp],
    [cr, sr, 0, -sr, cr, 0, 0, 0, 1],
  );
}
const upright: Mat3 = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const maxTilt = 50;

// Animate all visible badges on one clock, and copy them in one batch.
type Draw = (time: number, batch: SceneTile[]) => (() => void) | undefined;
let scheduled = new Set<Draw>();
let frameId = 0;
function drawFrame(time: number) {
  frameId = 0;
  const callbacks = scheduled;
  scheduled = new Set();
  const batch: SceneTile[] = [];
  const ready: (() => void)[] = [];
  for (const draw of callbacks) {
    const firstPaint = draw(time, batch);
    if (firstPaint) ready.push(firstPaint);
  }
  drawTiles(batch);
  // onReady may synchronously read or export any canvas in this batch.
  for (const notify of ready) notify();
}

export const BallChainBadge = forwardRef<HTMLCanvasElement, BallChainBadgeProps>(
  function BallChainBadge(
    { logo, alt = '', className, style, onLogoError, onReady, onViewChange, ...props },
    ref,
  ) {
    const options = { ...ballChainBadgeDefaults, ...props };
    const wrapper = useRef<HTMLSpanElement>(null);
    const settings = useRef(options);
    const error = useRef(onLogoError);
    const ready = useRef(onReady);
    const viewChange = useRef(onViewChange);
    const refresh = useRef<(previous: BallChainBadgeSettings) => void>(() => {});
    const [failed, setFailed] = useState<string>();
    useEffect(() => {
      error.current = onLogoError;
      ready.current = onReady;
      viewChange.current = onViewChange;
      const previous = settings.current;
      const changed = (Object.keys(options) as (keyof BallChainBadgeSettings)[]).some(
        (key) => previous[key] !== options[key],
      );
      settings.current = options;
      if (changed) refresh.current(previous);
    });
    useEffect(() => {
      const host = wrapper.current!;
      const canvas = host.querySelector('canvas')!;
      const image = new Image();
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const id = ++nextId;
      let active = true,
        visible = false,
        loaded = false,
        busy = false,
        rendered = false;
      let source: PreparedLogo | undefined;
      let gpu: ReturnType<typeof uploadBadge>;
      let workerEnabled = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
      let requestedResolution = 0,
        sourceResolution = 0;
      let sourceBackground: BadgeBackground | undefined;
      let width = 0,
        height = 0;

      let plate: Plate | undefined;
      let chain: Chain | undefined;
      let chainKey = '';
      let entrance = true;
      let released = 0;
      let lastTime = 0;

      let { yaw, tilt, rotation } = settings.current;
      const shown = { yaw, tilt, rotation };
      let drag:
        | {
            id: number;
            kind: 'pull' | 'orbit' | 'spin';
            x: number;
            y: number;
            span: number;
            startYaw: number;
            startTilt: number;
            startRotation: number;
            angle: number;
            moved: boolean;
          }
        | undefined;

      function fail() {
        loaded = false;
        if (!active) return;
        setFailed(logo);
        error.current?.();
      }
      function schedule() {
        if (!active || !visible || document.hidden || !width || !height) return;
        if (!frameId) frameId = requestAnimationFrame(drawFrame);
        scheduled.add(draw);
      }

      // The world origin is the center of the resting artwork.
      function frameOf(w: number, h: number, s: BallChainBadgeSettings) {
        const { unit, radius } = source!;
        const border = (clamp(s.rim, 4, 0.4) + clamp(s.padding, 14)) * unit;
        const span = 0.96 * Math.min(w, h) * clamp(s.size, 1.4, 0.1);
        const pixel = Math.hypot(2 * (radius + border), unit * 12) / span;
        const lower = s.hold === 'chain' ? 0.05 : -0.04;
        return { pixel, x: w / 2, y: h / 2 + Math.round(h * lower) };
      }
      function viewOf(s: BallChainBadgeSettings) {
        return s.hold === 'chain' ? orbitView(shown.yaw, shown.tilt) : upright;
      }
      function gone() {
        const { pixel, y } = frameOf(width, height, settings.current);
        const floor = ((height - y) * pixel) / source!.unit + 12;
        const V = viewOf(settings.current);
        const { p, count } = chain!;
        for (let i = 0; i < count; i++)
          if (V[1] * p[i * 3] + V[4] * p[i * 3 + 1] + V[7] * p[i * 3 + 2] < floor) return false;
        return true;
      }
      const poseNow = () => heldPose(shown.yaw, shown.tilt, shown.rotation);

      // Rebuild the solid and its chain only when their shape changes.
      function assemble(s: BallChainBadgeSettings) {
        const { unit } = source!;
        const bead = clamp(s.beadSize, 12, 3) / 2;
        const border = clamp(s.rim, 4, 0.4) + clamp(s.padding, 14);
        const depth = clamp(s.depth, 12, 0.8);
        const frame = frameOf(width, height, s);
        const above = (frame.y * frame.pixel) / unit;
        const key = [
          s.hold,
          bead,
          border,
          depth,
          s.holeOffset,
          Math.round(above / 6),
          sourceResolution,
          sourceBackground,
        ].join(':');
        if (chain && key === chainKey && !entrance) return;
        chainKey = key;
        plate = buildPlate(source!, border, bead, s.holeOffset);
        chain = createChain({
          plate,
          depth,
          bead,
          gravity: earth * clamp(s.gravity, 3, 0.05),
          hold: s.hold,
          // Long enough to leave the frame even when it is seen from below.
          drop: Math.max(24, above + plate.tab.y) / Math.cos(maxTilt * radians) + 12,
          loop,
          spread: s.spread,
        });
        if (s.hold === 'badge') chain.reset(poseNow());
        if (motion.matches) {
          // Show the outcome of the fall without the fall.
          for (let i = 0; i < 360 && !chain.resting; i++) chain.step(1 / 60);
        } else if (entrance && s.hold === 'chain') chain.raise(above + plate.bounds[3] + 24);
        entrance = false;
        released = 0;
        drag = undefined;
      }

      function capture(longEdge = 2048) {
        const output = document.createElement('canvas');
        const scale = clamp(longEdge, 4096, 1) / Math.max(canvas.width, canvas.height);
        output.width = Math.max(1, Math.round(canvas.width * scale));
        output.height = Math.max(1, Math.round(canvas.height * scale));
        const s = settings.current;
        if (active && gpu && chain && plate) {
          const frame = frameOf(output.width, output.height, s);
          const scene: Scene = { chain, plate, view: viewOf(s), frame };
          if (gpu.draw(output, { ...s, shadow: false }, scene, true)) return output;
        }
        output.getContext('2d')!.drawImage(canvas, 0, 0, output.width, output.height);
        return output;
      }
      function drop() {
        if (!active || !chain || motion.matches) return;
        endDrag(false);
        if (chain.hold === 'chain') {
          if (!released) released = performance.now();
          chain.release();
        } else entrance = true;
        schedule();
      }

      function receive(result?: PreparedLogo) {
        busy = false;
        if (!active) return;
        if (!result) {
          workerEnabled = false;
          sourceResolution = 0;
        } else install(result);
        schedule();
      }
      function install(result: PreparedLogo) {
        gpu?.dispose();
        source = result;
        chainKey = '';
        gpu = uploadBadge(result);
        // Without WebGL there is no metal to show. Keep the plain logo.
        if (!gpu) fail();
      }

      function draw(time: number, batch: SceneTile[]) {
        if (!active || !visible || document.hidden || busy || !width || !height) return;
        const s = settings.current;
        const resolution = workerEnabled ? requestedResolution : Math.min(requestedResolution, 896);
        if (resolution !== sourceResolution || sourceBackground !== s.background) {
          if (!loaded) {
            if (!image.src) image.src = logo;
            return;
          }
          try {
            sourceResolution = resolution;
            sourceBackground = s.background;
            const pixels = readLogo(image, resolution);
            if (workerEnabled) {
              busy = true;
              prepareInWorker({ id, pixels, background: s.background }, receive);
              return;
            }
            install(prepareLogo(pixels, s.background));
          } catch {
            busy = false;
            fail();
            return;
          }
        }
        if (!gpu || !source) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;

        const dt = clamp((time - lastTime) / 1000, 1 / 30, 1 / 240);
        lastTime = time;
        // The next chain comes in when the last bead has left the frame.
        if (released && (time - released > 2500 || gone())) entrance = true;
        assemble(s);
        // Follow the pointer on display frames, taking the shortest path.
        const follow = 1 - Math.exp(-dt / 0.018);
        const turn = {
          yaw: wrapAngle(yaw - shown.yaw),
          tilt: wrapAngle(tilt - shown.tilt),
          rotation: wrapAngle(rotation - shown.rotation),
        };
        const turning =
          Math.max(Math.abs(turn.yaw), Math.abs(turn.tilt), Math.abs(turn.rotation)) > 0.05;
        for (const key of ['yaw', 'tilt', 'rotation'] as const)
          shown[key] = wrapAngle(
            shown[key] + turn[key] * (turning && !motion.matches ? follow : 1),
          );
        if (turning && s.hold === 'badge') chain!.turnTo(poseNow());

        const moving = !motion.matches && (!chain!.resting || !!drag);
        if (moving) chain!.step(dt);
        else if (turning && s.hold === 'badge') chain!.step(dt);
        const still = !moving && !turning;
        const scene: Scene = {
          chain: chain!,
          plate: plate!,
          view: viewOf(s),
          frame: frameOf(width, height, s),
        };
        if (!gpu.draw(canvas, s, scene, still, batch)) {
          // The context was lost. Upload the logo again.
          gpu = undefined;
          sourceResolution = 0;
          schedule();
          return;
        }
        if (!still) schedule();
        if (!rendered) return firstPaint;
      }
      function firstPaint() {
        if (!active) return;
        rendered = true;
        updateInteraction();
        ready.current?.({ canvas, capture, drop });
      }

      function canDrag() {
        return rendered && settings.current.interactive && !motion.matches;
      }
      function updateInteraction() {
        const enabled = canDrag();
        canvas.style.cursor = enabled ? (drag ? 'grabbing' : 'grab') : '';
        canvas.style.touchAction = enabled ? 'none' : '';
        canvas.style.userSelect = enabled ? 'none' : '';
      }
      /** Pointer position in camera space, in badge units. */
      function locate(e: PointerEvent): [number, number] {
        const box = canvas.getBoundingClientRect();
        const { pixel, x, y } = frameOf(width, height, settings.current);
        const scale = pixel / source!.unit;
        return [
          (((e.clientX - box.left) / box.width) * width - x) * scale,
          (((e.clientY - box.top) / box.height) * height - y) * scale,
        ];
      }
      /** The closest bead, or the badge, under the pointer. */
      function pick([gx, gy]: [number, number]) {
        const s = settings.current;
        const V = viewOf(s);
        const { p, count, bead, center, rotation: badge } = chain!;
        let index = -2,
          depth = -Infinity;
        const R = multiply(V, badge);
        const c = [0, 1, 2].map(
          (r) => V[r] * center[0] + V[3 + r] * center[1] + V[6 + r] * center[2],
        );
        if (Math.abs(R[8]) > 0.05) {
          const z = c[2] - (R[6] * (gx - c[0]) + R[7] * (gy - c[1])) / R[8];
          const d = [gx - c[0], gy - c[1], z - c[2]];
          const lx = R[0] * d[0] + R[1] * d[1] + R[2] * d[2] + plate!.mass.x,
            ly = R[3] * d[0] + R[4] * d[1] + R[5] * d[2] + plate!.mass.y;
          if (plate!.distance(lx, ly) < 1) {
            index = -1;
            depth = z;
          }
        }
        for (let i = 0; i < count; i++) {
          const [wx, wy, wz] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
          const x = V[0] * wx + V[3] * wy + V[6] * wz,
            y = V[1] * wx + V[4] * wy + V[7] * wz,
            z = V[2] * wx + V[5] * wy + V[8] * wz;
          if (Math.hypot(x - gx, y - gy) > bead * 1.7 || z < depth) continue;
          depth = z;
          index = i;
        }
        const world = [0, 1, 2].map(
          (r) => V[r * 3] * gx + V[r * 3 + 1] * gy + V[r * 3 + 2] * depth,
        ) as Vec3;
        return { index, world, V };
      }
      function start(e: PointerEvent) {
        if (drag || e.button !== 0 || !e.isPrimary || !canDrag() || !chain || released) return;
        const box = canvas.getBoundingClientRect();
        const span = Math.min(box.width, box.height);
        if (!span) return;
        canvas.setPointerCapture(e.pointerId);
        const s = settings.current;
        const point = locate(e);
        const { index, world, V } = pick(point);
        const pull = index >= 0 || (index === -1 && s.hold === 'chain');
        const turn = s.hold === 'badge' && (e.shiftKey || s.dragMode === 'spin') ? 'spin' : 'orbit';
        drag = {
          id: e.pointerId,
          kind: pull ? 'pull' : turn,
          x: e.clientX,
          y: e.clientY,
          span,
          startYaw: yaw,
          startTilt: tilt,
          startRotation: rotation,
          angle: Math.atan2(point[1], point[0]),
          moved: false,
        };
        if (pull) chain.grab(index, world, [V[0], V[3], V[6]], [V[1], V[4], V[7]], point);
        updateInteraction();
        schedule();
      }
      function move(e: PointerEvent) {
        if (!drag || drag.id !== e.pointerId) return;
        if (drag.kind === 'pull') {
          chain?.drag(locate(e));
          return;
        }
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 3) return;
        drag.moved = true;
        if (drag.kind === 'spin') {
          // Turn like a dial. The sense flips when the back is in front.
          const [x, y] = locate(e);
          if (Math.hypot(x, y) < 5) return;
          const angle = Math.atan2(y, x);
          const facing = Math.cos(yaw * radians) * Math.cos(tilt * radians) < 0 ? -1 : 1;
          rotation = wrapAngle(rotation + wrapAngle((angle - drag.angle) / radians) * facing);
          drag.angle = angle;
        } else if (settings.current.hold === 'chain') {
          yaw = wrapAngle(drag.startYaw + (dx * 200) / drag.span);
          tilt = clamp(drag.startTilt - (dy * 120) / drag.span, maxTilt, -maxTilt);
        } else {
          yaw = wrapAngle(drag.startYaw + (dx * 240) / drag.span);
          tilt = wrapAngle(drag.startTilt - (dy * 240) / drag.span);
        }
        schedule();
      }
      function endDrag(notify = true) {
        if (!drag) return;
        const { id: pointer, moved, kind } = drag;
        if (kind === 'spin' && moved && Math.abs(rotation) <= 3) rotation = 0;
        drag = undefined;
        chain?.letGo();
        if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
        updateInteraction();
        schedule();
        if (moved && active && notify) viewChange.current?.({ yaw, tilt, rotation });
      }
      function blur() {
        endDrag();
      }
      function release(e: PointerEvent) {
        if (drag?.id === e.pointerId) endDrag();
      }
      function sync(previous: BallChainBadgeSettings) {
        const s = settings.current;
        if (!canDrag()) endDrag(false);
        if (previous.yaw !== s.yaw) yaw = s.yaw;
        if (previous.tilt !== s.tilt) tilt = s.tilt;
        if (previous.rotation !== s.rotation) rotation = s.rotation;
        if (previous.hold !== s.hold) {
          endDrag(false);
          entrance = true;
        }
        if (s.hold === 'chain') tilt = clamp(tilt, maxTilt, -maxTilt);
        if (previous.size !== s.size) measure();
        chain?.setGravity(earth * clamp(s.gravity, 3, 0.05));
        // Without motion there is no swing to the new shape. Show it at once.
        if (motion.matches && previous.spread !== s.spread) chainKey = '';
        chain?.setSpread(s.spread);
        updateInteraction();
        schedule();
      }
      function preferenceChanged() {
        chainKey = '';
        sync(settings.current);
      }
      function visibilityChanged() {
        if (!visible || document.hidden) endDrag();
        else schedule();
      }
      function measure() {
        // Sample the logo for the size of the badge, not of the whole frame.
        const span = Math.min(width, height) * clamp(settings.current.size, 1.4, 0.1);
        requestedResolution = clamp(
          Math.ceil(Math.max(span * 1.45, Math.min(1024, span * 2)) / 128) * 128,
          1536,
          384,
        );
      }
      const resize = new ResizeObserver(([entry]) => {
        const { width: w, height: h } = entry.contentRect;
        const ratio = Math.min(
          Math.max(2, window.devicePixelRatio || 1),
          2.5,
          2560 / Math.max(w, h),
        );
        width = Math.round(w * ratio);
        height = Math.round(h * ratio);
        measure();
        schedule();
      });
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !image.src) image.src = logo;
        visibilityChanged();
      });
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => {
        loaded = true;
        schedule();
      };
      image.onerror = fail;
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      setFailed(undefined);
      refresh.current = sync;
      resize.observe(host);
      intersection.observe(host);
      updateInteraction();
      motion.addEventListener('change', preferenceChanged);
      document.addEventListener('visibilitychange', visibilityChanged);
      canvas.addEventListener('pointerdown', start);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', release);
      canvas.addEventListener('pointercancel', release);
      canvas.addEventListener('lostpointercapture', release);
      window.addEventListener('blur', blur);
      return () => {
        active = false;
        endDrag(false);
        if (scheduled.delete(draw) && !scheduled.size) {
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
        if (waiting.has(id)) forget(id);
        gpu?.dispose();
        resize.disconnect();
        intersection.disconnect();
        image.onload = image.onerror = null;
        refresh.current = () => {};
        motion.removeEventListener('change', preferenceChanged);
        document.removeEventListener('visibilitychange', visibilityChanged);
        canvas.removeEventListener('pointerdown', start);
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', release);
        canvas.removeEventListener('pointercancel', release);
        canvas.removeEventListener('lostpointercapture', release);
        window.removeEventListener('blur', blur);
      };
    }, [logo]);
    const fallback = failed === logo;
    return (
      <span
        ref={wrapper}
        className={className}
        style={{
          display: 'inline-block',
          width: 280,
          maxWidth: '100%',
          position: 'relative',
          aspectRatio: '4 / 5',
          verticalAlign: 'middle',
          ...style,
        }}
      >
        <canvas
          ref={ref}
          role={alt ? 'img' : undefined}
          aria-label={alt || undefined}
          aria-hidden={!alt || fallback}
          style={{ display: fallback ? 'none' : 'block', width: '100%', height: '100%' }}
        />
        {fallback && (
          <img
            src={logo}
            alt={alt}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        )}
      </span>
    );
  },
);
