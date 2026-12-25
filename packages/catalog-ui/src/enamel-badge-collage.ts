import { animate } from 'motion';
import { enamelBadgeDefaults } from '../../components/src/enamel-badge';

import type { badgeExamples } from './enamel-badge-examples';

const { mode, yaw, tilt, rotation } = enamelBadgeDefaults;
export const collageView = { mode, yaw, tilt, rotation };

// Centres are fractions of the space available after reserving a radius
// on each side. Offsets let the shared controls move every pin together.
type Placement = { x: number; y: number; angle: number; yawOffset?: number; tiltOffset?: number };
export const initialCollage = {
  rainbow: { x: 0.285, y: 0.464, angle: 2 },
  google: { x: 1, y: 0.11, angle: 2 },
  microsoft: { x: 0.098, y: 0.062, angle: 10 },
  meta: { x: 0.495, y: 0, angle: 3 },
  figma: { x: 0, y: 0.779, angle: -2 },
  spotify: { x: 0.74, y: 1, angle: -9 },
  youtube: { x: 0.681, y: 0.395, angle: 0, yawOffset: 29.5 - yaw, tiltOffset: 19.4 - tilt },
  amazon: { x: 0.341, y: 1, angle: -9 },
  tux: { x: 1, y: 0.662, angle: -16 },
} satisfies Record<keyof typeof badgeExamples, Placement>;

export function scatterPins(count: number): Placement[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    angle: Math.round(Math.random() * 44 - 22),
  }));
}

export type PinTurn = (degrees: number) => void;

export function animatePinBurst(
  board: HTMLElement,
  turns: ReadonlyMap<number, PinTurn | undefined>,
) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;

  // Measure all resting positions before starting any compositor transforms.
  const bounds = board.getBoundingClientRect();
  const pins = Array.from(board.querySelectorAll<HTMLElement>(':scope > span'), (pin) => {
    const box = pin.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2 - (box.left + box.width / 2);
    const y = bounds.top + bounds.height / 2 - (box.top + box.height / 2);
    return { pin, x, y };
  });
  const animations = pins.map(({ pin, x, y }, i) => {
    const distance = Math.hypot(x / bounds.width, y / bounds.height);
    let turn = turns.get(i);
    function takeOver(event: PointerEvent) {
      if (
        event.target instanceof HTMLCanvasElement &&
        event.target.hasPointerCapture(event.pointerId)
      ) {
        turn = undefined;
      }
    }
    function finish() {
      pin.removeEventListener('pointerdown', takeOver);
      turn?.(0);
    }
    // The browser carries the pin outwards from the very first frame. The renderer
    // handles the turn so the gold edge, reverse and reflections follow the same
    // camera as dragging.
    pin.addEventListener('pointerdown', takeOver);
    const timing = {
      delay: Math.max(0, 0.13 - distance * 0.22),
      duration: 1.68 + (i % 4) * 0.085,
      ease: [0.19, 0.78, 0.23, 1.08] as const,
    };
    const flight = pin.animate(
      { transform: [`translate3d(${x}px, ${y}px, 0) scale(0)`, 'none'] },
      {
        delay: timing.delay * 1000,
        duration: timing.duration * 1000,
        easing: `cubic-bezier(${timing.ease})`,
        fill: 'backwards',
      },
    );
    const spin = animate(i % 2 ? -360 : 360, 0, {
      ...timing,
      onUpdate: (degrees) => turn?.(degrees),
      onComplete: finish,
    });
    return () => {
      flight.cancel();
      spin.stop();
      finish();
    };
  });
  const cancel = () => animations.forEach((stop) => stop());
  reduced.addEventListener('change', cancel);
  return () => {
    reduced.removeEventListener('change', cancel);
    cancel();
  };
}

export function arrangePins(pins: readonly Placement[], aspect: number) {
  // Coordinates are in board heights so distances work in portrait and landscape.
  const spacing = Math.sqrt(aspect / pins.length);
  let diameter = Math.min(spacing * 0.74, Math.min(aspect, 1) * 0.94);
  const radius = diameter / 2;
  const centers = pins.map(({ x, y, angle, yawOffset = 0, tiltOffset = 0 }) => ({
    x: radius + x * (aspect - diameter),
    y: radius + y * (1 - diameter),
    angle,
    yawOffset,
    tiltOffset,
  }));

  // Push close pairs apart. Reserve extra room between pins, while allowing
  // the outermost pins to reach the edges of the available background.
  for (let pass = 0; pass < 48; pass++) {
    let moved = false;
    for (const [i, a] of centers.entries()) {
      for (let j = 0; j < i; j++) {
        const b = centers[j];
        const dx = a.x - b.x,
          dy = a.y - b.y;
        const distance = Math.hypot(dx, dy);
        const gap = spacing * 0.94 - distance;
        if (gap < 0.0001) continue;
        const shiftX = distance ? (dx * gap) / (2 * distance) : gap / 2;
        const shiftY = distance ? (dy * gap) / (2 * distance) : 0;
        a.x += shiftX;
        b.x -= shiftX;
        a.y += shiftY;
        b.y -= shiftY;
        moved = true;
      }
    }
    if (!moved) break;
    for (const a of centers) {
      a.x = Math.max(radius, Math.min(aspect - radius, a.x));
      a.y = Math.max(radius, Math.min(1 - radius, a.y));
    }
  }
  // On narrow screens use the closest pair to limit the whole set equally.
  for (const [i, a] of centers.entries()) {
    for (let j = 0; j < i; j++) {
      const b = centers[j];
      diameter = Math.min(diameter, 0.88 * Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return centers.map(({ x, y, ...orientation }) => ({
    left: x / aspect,
    top: y,
    width: diameter / aspect,
    ...orientation,
  }));
}
