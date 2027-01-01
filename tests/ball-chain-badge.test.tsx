import { fireEvent, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import {
  BallChainBadge,
  ballChainBadgeDefaults,
  type BallChainBadgeHandle,
} from '../packages/components/src/ball-chain-badge';
import { createChain, linkPitch } from '../packages/components/src/ball-chain-badge/chain-physics';
import { buildPlate } from '../packages/components/src/ball-chain-badge/chain-plate';
import { uploadBadge } from '../packages/components/src/ball-chain-badge/chain-studio';
import {
  prepareLogo,
  type PreparedLogo,
} from '../packages/components/src/enamel-badge/enamel-material';
import metadata from '../packages/catalog-data/src/components/ball-chain-badge.json';

type Paint = (x: number, y: number) => number[] | false;
function logoOf(paint: Paint, size = 320) {
  const image = new ImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const color = paint((x + 0.5) / size, (y + 0.5) / size);
      if (color) image.data.set([...color, 255], (y * size + x) * 4);
    }
  return prepareLogo(image, 'auto');
}
const disc = () => logoOf((x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.45 && [220, 30, 30]);
// Four loose tiles, and a letter with a loose underline.
const tiles = () =>
  logoOf((x, y) => {
    const u = (x * 2) % 1,
      v = (y * 2) % 1;
    return u > 0.08 && u < 0.92 && v > 0.08 && v < 0.92 && [30, 90, 220];
  });
const underlined = () =>
  logoOf(
    (x, y) =>
      (Math.hypot(x - 0.42, y - 0.36) < 0.28 ||
        (Math.abs(y - 0.82) < 0.05 && x > 0.1 && x < 0.9)) && [240, 150, 20],
  );
const inkDistance = (logo: PreparedLogo, x: number, y: number) => {
  const i = Math.floor(x * logo.unit + logo.width / 2),
    j = Math.floor(y * logo.unit + logo.height / 2);
  return i < 0 || j < 0 || i >= logo.width || j >= logo.height
    ? Infinity
    : logo.outline[j * logo.width + i] / logo.unit;
};
const bead = 3.2;
const shapes = { disc, tiles, underlined };

it('keeps the controls and the renderer in sync', () => {
  expect(Object.fromEntries(metadata.controls.map((c) => [c.name, c.defaultValue]))).toEqual(
    ballChainBadgeDefaults,
  );
});

it.each(Object.entries(shapes))('puts the hole of %s outside the logo and its rim', (_, make) => {
  const logo = make();
  for (const border of [1.8, 8])
    for (const offset of [0, 22]) {
      const { tab, distance } = buildPlate(logo, border, bead, offset);
      expect(tab.hole).toBeGreaterThan(bead);
      expect(distance(tab.x, tab.y)).toBeGreaterThan(0);
      for (let a = 0; a < 2 * Math.PI; a += 0.05) {
        const [x, y] = [tab.x + Math.cos(a) * tab.hole, tab.y + Math.sin(a) * tab.hole];
        // Clear of the enamel and of the metal rim around it.
        expect(inkDistance(logo, x, y)).toBeGreaterThan(border);
        // Metal all the way around the hole.
        const wall = (tab.hole + tab.radius) / 2;
        expect(distance(tab.x + Math.cos(a) * wall, tab.y + Math.sin(a) * wall)).toBeLessThan(0);
      }
    }
});

it.each(Object.entries(shapes))('hangs every part of %s from one piece of metal', (_, make) => {
  const { distance, bounds, tab } = buildPlate(make(), 1.8, bead);
  const cell = 0.6;
  const cols = Math.ceil((bounds[2] - bounds[0]) / cell),
    rows = Math.ceil((bounds[3] - bounds[1]) / cell);
  const at = (k: number) =>
    [
      bounds[0] + ((k % cols) + 0.5) * cell,
      bounds[1] + (Math.floor(k / cols) + 0.5) * cell,
    ] as const;
  const solid = Array.from({ length: cols * rows }, (_, k) => distance(...at(k)) < 0);
  const ring = solid.findIndex(
    (inside, k) => inside && Math.hypot(at(k)[0] - tab.x, at(k)[1] - tab.y) < tab.radius,
  );
  const seen = new Set([ring]);
  for (const k of seen)
    for (const next of [k - 1, k + 1, k - cols, k + cols])
      if (solid[next] && Math.abs((next % cols) - (k % cols)) < 2) seen.add(next);
  expect(seen.size).toBe(solid.filter(Boolean).length);
});

function chainOf(hold: 'chain' | 'badge', make = disc) {
  const plate = buildPlate(make(), 1.8, bead);
  const chain = createChain({ plate, depth: 6, bead, gravity: 1400, hold, drop: 120, loop: 28 });
  return { plate, chain };
}
function inspect({ p, count }: ReturnType<typeof createChain>) {
  const gap = (i: number, j: number) =>
    Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
  let longest = 0,
    closest = Infinity;
  for (let i = 0; i + 1 < count; i++) longest = Math.max(longest, gap(i, i + 1));
  for (let i = 0; i < count; i++)
    for (let j = i + 1; j < count; j++) closest = Math.min(closest, gap(i, j));
  return { longest: longest / linkPitch(bead), closest: closest / (2 * bead) };
}

it('falls, is caught by the chain and comes to rest facing forward', () => {
  const { chain, plate } = chainOf('chain');
  const rest = [...chain.center];
  chain.raise(260);
  expect(chain.center[1]).toBeLessThan(rest[1] - 200);
  let lowest = -Infinity,
    seconds = 0;
  while (!chain.resting && seconds < 20) {
    chain.step(1 / 60);
    seconds += 1 / 60;
    lowest = Math.max(lowest, chain.center[1]);
    const { longest, closest } = inspect(chain);
    // Links do not stretch like elastic and beads do not merge.
    expect(longest).toBeLessThan(1.45);
    expect(closest).toBeGreaterThan(0.9);
  }
  expect(seconds).toBeLessThan(16);
  // The weight drops past the resting height only by the give of the links.
  expect(lowest).toBeLessThan(rest[1] + 25);
  expect(Math.abs(chain.center[1] - rest[1])).toBeLessThan(6);
  expect(Math.abs(Math.atan2(chain.rotation[6], chain.rotation[8]))).toBeLessThan(0.12);
  // The chain still goes through the ring.
  const { tab, mass } = plate;
  const [dx, dy, dz] = [0, 1, 2].map((c) => chain.p[chain.middle * 3 + c] - chain.center[c]);
  const R = chain.rotation;
  const x = R[0] * dx + R[1] * dy + R[2] * dz + mass.x,
    y = R[3] * dx + R[4] * dy + R[5] * dz + mass.y;
  expect(Math.hypot(x - tab.x, y - tab.y)).toBeLessThan(tab.hole + bead);
});

it('drapes a loose chain over a held badge without passing through it', () => {
  const { chain, plate } = chainOf('badge');
  const before = [...chain.center];
  for (let i = 0; i < 300; i++) chain.step(1 / 60);
  expect([...chain.center]).toEqual(before);
  let highest = Infinity;
  for (let i = 0; i < chain.count; i++) {
    const [x, y, z] = chain.p.slice(i * 3, i * 3 + 3);
    highest = Math.min(highest, y);
    // Inside the thickness of the plate a bead has to be next to the metal.
    if (Math.abs(z) < 3)
      expect(
        plate.distance(x + plate.mass.x - before[0], y + plate.mass.y - before[1]),
      ).toBeGreaterThan(bead * 0.7);
  }
  // Nothing floats above the ring any more.
  expect(highest).toBeGreaterThan(plate.tab.y - plate.tab.radius - 3 * bead);
});

const ring =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="46" fill="red"/></svg>',
  );
const canvasOf = (container: HTMLElement) => container.querySelector('canvas')!;
const alphaAt = (canvas: HTMLCanvasElement, x: number, y: number) =>
  canvas.getContext('2d')!.getImageData(canvas.width * x, canvas.height * y, 1, 1).data;

it.each([0.2, 0.8])(
  'opens into a V and closes again, level and facing forward (side %s)',
  (side) => {
    const spread = 14;
    expect(ballChainBadgeDefaults.spread).toBe(0);
    const plate = buildPlate(disc(), 1.8, bead);
    vi.spyOn(Math, 'random').mockReturnValue(side);
    const chain = createChain({
      plate,
      depth: 6,
      bead,
      gravity: 1400,
      hold: 'chain',
      drop: 130,
      loop: 28,
      spread,
    });
    const settle = () => {
      for (let f = 0; f < 60 * 20 && !chain.resting; f++) chain.step(1 / 60);
      expect(chain.resting).toBe(true);
      const { p, count, middle, rotation: R } = chain;
      // Roll and turn of the badge, in degrees.
      expect(Math.abs(Math.atan2(R[1], R[0]) * 57.3)).toBeLessThan(1.5);
      expect(Math.abs(Math.atan2(R[6], R[8]) * 57.3)).toBeLessThan(5);
      const opening = Math.atan2(p[(count - 1) * 3] - p[0], p[middle * 3 + 1] - p[1]);
      return opening * 57.3;
    };
    chain.raise(200);
    expect(Math.abs(settle() - spread)).toBeLessThan(2);
    chain.setSpread(0);
    expect(chain.resting).toBe(false);
    expect(Math.abs(settle())).toBeLessThan(0.1);
    vi.mocked(Math.random).mockRestore();
  },
);

it.each([
  ['up and out of the frame', (t: number) => [t * 60, -t * 420]],
  ['in circles', (t: number) => [Math.sin(t * 22) * 70, -60 + Math.cos(t * 22) * 70]],
])(
  'untangles by itself and never freezes after it is thrown %s',
  (_, path) => {
    const plate = buildPlate(disc(), 1.8, bead);
    for (const [throwFor, x, spread] of [
      [22, -20, 0],
      [35, 12, 14],
      [48, 24, 0],
      [66, 0, 14],
    ]) {
      const chain = createChain({
        plate,
        depth: 6,
        bead,
        gravity: 1400,
        hold: 'chain',
        drop: 130,
        loop: 28,
        spread,
      });
      const from: [number, number] = [chain.center[0] + x, chain.center[1] + 10];
      chain.grab(-1, [...from, 0], [1, 0, 0], [0, 1, 0], [...from]);
      for (let f = 0; f < throwFor; f++) {
        const [dx, dy] = path(f / 60);
        chain.drag([from[0] + dx, from[1] + dy]);
        chain.step(1 / 60);
      }
      chain.letGo();
      for (let f = 0; f < 60 * 25 && !chain.resting; f++) chain.step(1 / 60);
      expect(chain.resting).toBe(true);
      // Back where a free chain hangs: level, facing forward and at full length.
      const { rotation: R, center } = chain;
      expect(Math.abs(Math.atan2(R[1], R[0]) * 57.3)).toBeLessThan(2);
      expect(Math.abs(Math.atan2(R[6], R[8]) * 57.3)).toBeLessThan(9);
      expect(Math.abs(center[1])).toBeLessThan(6);
    }
  },
  30_000,
);

it('looks at the badge without skewing its horizontal lines', () => {
  const { yaw, tilt } = ballChainBadgeDefaults;
  expect(Math.sin((tilt * Math.PI) / 180) * Math.tan((yaw * Math.PI) / 180)).toBeCloseTo(0);
});

/** How far the chain runs from the center of the hole, in hole radii. */
function escape(
  { p, count, center, rotation: R }: ReturnType<typeof createChain>,
  { tab, mass }: ReturnType<typeof buildPlate>,
) {
  const hole = [0, 1, 2].map(
    (a) => center[a] + R[a] * (tab.x - mass.x) + R[3 + a] * (tab.y - mass.y),
  );
  let nearest = Infinity;
  for (let i = 0; i + 1 < count; i++) {
    const wire = [0, 1, 2].map((a) => p[i * 3 + 3 + a] - p[i * 3 + a]);
    const to = [0, 1, 2].map((a) => hole[a] - p[i * 3 + a]);
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const t = Math.min(1, Math.max(0, dot(wire, to) / dot(wire, wire)));
    nearest = Math.min(nearest, Math.hypot(...to.map((v, a) => v - wire[a] * t)));
  }
  return nearest / tab.hole;
}

// Frames that the chain may cut through the ring while it untangles. Only the
// most extreme sizes need any.
it.each([
  ['a thin badge on big beads', 12, 0.8, 10],
  ['a thin badge on small beads', 3, 2, 10],
  ['a thick badge on small beads', 3, 12, 10],
  ['the default badge', 6.4, 6, 0],
])(
  'never drops %s, not even when it is flung around',
  (_, size, depth, allowed) => {
    const radius = size / 2;
    const plate = buildPlate(disc(), 1.8, radius, -20);
    // The fall starts from a random side.
    const luck = vi.spyOn(Math, 'random');
    for (const [side, spread] of [
      [0.2, 14],
      [0.8, 0],
    ]) {
      luck.mockReturnValue(side);
      const chain = createChain({
        plate,
        depth,
        bead: radius,
        gravity: 1400,
        hold: 'chain',
        drop: 130,
        loop: 28,
        spread,
      });
      let seed = 7;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
      let outside = 0;
      const run = (frames: number) => {
        for (let f = 0; f < frames; f++) {
          chain.step(1 / 60);
          if (escape(chain, plate) > 1.6) outside++;
        }
      };
      chain.raise(200);
      run(70);
      const [x, y] = [chain.center[0] + 10, chain.center[1] + 15];
      chain.grab(-1, [x, y, 0], [1, 0, 0], [0, 1, 0], [x, y]);
      for (let i = 0; i < 24; i++) {
        chain.drag([x + random() * 260, y + random() * 220 - 40]);
        run(9);
      }
      chain.letGo();
      run(120);
      expect(outside).toBeLessThanOrEqual(allowed);
      for (let f = 0; f < 60 * 25 && !chain.resting; f++) chain.step(1 / 60);
      expect(chain.resting).toBe(true);
      expect(escape(chain, plate)).toBeLessThan(1);
    }
    luck.mockRestore();
  },
  30_000,
);

// The shader once had room for 14 beads. More of them lie on a held badge, and
// which ones cast a shadow changed on every frame.
it('lets every bead of a held chain cast a steady shadow', () => {
  const logo = logoOf(
    (x, y) => Math.abs(x - 0.5) < 0.45 && Math.abs(y - 0.5) < 0.47 && [250, 120, 90],
  );
  const plate = buildPlate(logo, 1.8, bead);
  const chain = createChain({
    plate,
    depth: 6,
    bead,
    gravity: 1400,
    hold: 'badge',
    drop: 130,
    loop: 28,
    spread: 0,
  });
  const size = 400;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const scale = size / 130;
  const gpu = uploadBadge(logo)!;
  const shot = () => {
    const view = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const frame = { pixel: logo.unit / scale, x: size / 2, y: size / 2 };
    const settings = { ...ballChainBadgeDefaults, hold: 'badge' as const };
    gpu.draw(canvas, settings, { chain, plate, view, frame }, false);
    return context.getImageData(0, 0, size, size).data;
  };
  // Lay the whole loop on the front in zigzag, every bead at the same height.
  const spot = (i: number) => {
    // Four rows of six, and one more column that closes the loop.
    const row = i < 24 ? Math.floor(i / 6) : 27 - i;
    const column = i < 24 ? (row % 2 ? 6 - (i % 6) : 1 + (i % 6)) : 0;
    return [(column - 3) * 12, (row - 1.5) * 18];
  };
  const lay = (height: (i: number) => number, aside = 0) => {
    for (let i = 0; i < chain.count; i++) {
      const [x, y] = spot(i);
      chain.p.set([x + aside, y, 3 + bead + height(i)], i * 3);
    }
  };
  lay(() => 0, 1000);
  const bare = shot();
  lay(() => 0);
  const covered = shot();
  for (let i = 0; i < chain.count; i++) {
    const [x, y] = spot(i);
    const row = Math.round(size / 2 + (y - 1.5 * bead) * scale);
    const at = (row * size + Math.round(size / 2 + (x - 0.9 * bead) * scale)) * 4;
    expect(bare[at] - covered[at]).toBeGreaterThan(12);
  }
  for (let round = 0; round < 6; round++) {
    // A hundredth of a pixel, in a different order every time.
    lay((i) => 0.004 * Math.sin(i * 2.4 + round * 1.7));
    const next = shot();
    let changed = 0;
    for (let i = 0; i < next.length; i += 4)
      if ([0, 1, 2].some((c) => Math.abs(next[i + c] - covered[i + c]) > 8)) changed++;
    expect(changed).toBeLessThan(40);
  }
  gpu.dispose();
});

it('draws the badge, the chain and a transparent export, and survives a drop', async () => {
  let handle: BallChainBadgeHandle | undefined;
  const ready = vi.fn((next: BallChainBadgeHandle) => (handle = next));
  const { container, unmount } = render(
    <BallChainBadge logo={ring} alt="Pin" yaw={0} tilt={0} shadow={false} onReady={ready} />,
  );
  const canvas = canvasOf(container);
  await waitFor(() => expect(ready).toHaveBeenCalledOnce(), { timeout: 15000 });
  await waitFor(() => expect(alphaAt(canvas, 0.5, 0.6)[0]).toBeGreaterThan(150), { timeout: 8000 });
  expect(alphaAt(canvas, 0.5, 0.6)[1]).toBeLessThan(90);
  expect(alphaAt(canvas, 0.03, 0.97)[3]).toBe(0);
  const output = handle!.capture(900);
  expect(Math.max(output.width, output.height)).toBe(900);
  expect(alphaAt(output, 0.5, 0.6)[3]).toBe(255);
  handle!.drop();
  await waitFor(() => expect(alphaAt(canvas, 0.5, 0.6)[3]).toBe(0), { timeout: 5000 });
  await waitFor(() => expect(alphaAt(canvas, 0.5, 0.6)[3]).toBe(255), { timeout: 8000 });
  expect(ready).toHaveBeenCalledOnce();
  unmount();
});

it('swings the badge that is pulled, and orbits when the empty space is dragged', async () => {
  const changed = vi.fn();
  const { container } = render(
    <BallChainBadge logo={ring} shadow={false} yaw={0} tilt={0} onViewChange={changed} />,
  );
  const canvas = canvasOf(container);
  await waitFor(() => expect(canvas.style.cursor).toBe('grab'), { timeout: 15000 });
  await waitFor(() => expect(alphaAt(canvas, 0.5, 0.6)[3]).toBe(255), { timeout: 8000 });
  await new Promise((done) => setTimeout(done, 2500));
  vi.spyOn(canvas, 'setPointerCapture').mockImplementation(() => {});
  const box = canvas.getBoundingClientRect();
  const at = (x: number, y: number) => ({
    pointerId: 7,
    isPrimary: true,
    button: 0,
    clientX: box.left + box.width * x,
    clientY: box.top + box.height * y,
  });
  fireEvent.pointerDown(canvas, at(0.5, 0.62));
  fireEvent.pointerMove(canvas, at(0.9, 0.5));
  await waitFor(() => expect(alphaAt(canvas, 0.24, 0.6)[3]).toBe(0), { timeout: 4000 });
  fireEvent.pointerUp(canvas, at(0.9, 0.5));
  // Pulling moves the badge, not the camera.
  expect(changed).not.toHaveBeenCalled();
  fireEvent.pointerDown(canvas, at(0.03, 0.95));
  fireEvent.pointerMove(canvas, at(0.33, 0.95));
  fireEvent.pointerUp(canvas, at(0.33, 0.95));
  expect(changed).toHaveBeenCalledOnce();
  expect(changed.mock.calls[0][0].yaw).toBeGreaterThan(30);
});

it('falls back to the logo when the image cannot be read', async () => {
  const failed = vi.fn();
  const { getByAltText } = render(
    <BallChainBadge logo="data:image/png;base64,AAAA" alt="Broken" onLogoError={failed} />,
  );
  await waitFor(() => expect(failed).toHaveBeenCalledOnce());
  expect(getByAltText('Broken')).toBeTruthy();
});
