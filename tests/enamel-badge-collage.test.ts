import { expect, it, vi } from 'vitest';
import {
  animatePinBurst,
  arrangePins,
  collageView,
  initialCollage,
  scatterPins,
} from '../packages/catalog-ui/src/enamel-badge-collage';

it.each([0.48, 0.62, 1, 1.15, 2.1, 3.2])(
  'spreads nine equal pins inside a board of aspect %s',
  (aspect) => {
    // Start with a tight cluster to exercise separation even on tall screens.
    const pins = Array.from({ length: 9 }, (_, i) => ({
      x: 0.3 + 0.01 * i,
      y: 0.36 + (i % 3) * 0.04,
      angle: i * 4 - 16,
    }));
    const positions = arrangePins(pins, aspect);
    expect(positions).toHaveLength(9);
    const diameter = positions[0].width * aspect;
    expect(diameter).toBeGreaterThan(0);
    for (const [i, a] of positions.entries()) {
      expect(a.width).toBe(positions[0].width);
      expect(a.angle).toBe(pins[i].angle);
      expect(Math.min(a.left, 1 - a.left) * aspect).toBeGreaterThanOrEqual(diameter / 2 - 1e-8);
      expect(Math.min(a.top, 1 - a.top)).toBeGreaterThanOrEqual(diameter / 2 - 1e-8);
      for (const b of positions.slice(0, i)) {
        expect(Math.hypot((a.left - b.left) * aspect, a.top - b.top)).toBeGreaterThan(
          diameter * 1.1,
        );
      }
    }
  },
);

it('keeps a scatter stable across redraws and resizing back to the original board', () => {
  const pins = scatterPins(9);
  const first = arrangePins(pins, 1.2);
  arrangePins(pins, 0.5);
  expect(arrangePins(pins, 1.2)).toEqual(first);
});

it('opens with YouTube level and facing right while the other pins keep the default tilt and yaw', () => {
  expect(collageView).toEqual({ mode: '3d', yaw: -19.2, tilt: 18.25, rotation: 0 });
  const pins = Object.values(initialCollage);
  const layout = arrangePins(pins, 773 / 702);
  const index = Object.keys(initialCollage);
  const byName = Object.fromEntries(layout.map((pin, i) => [index[i], pin]));
  expect(byName.youtube.angle).toBe(0);
  expect(collageView.yaw + byName.youtube.yawOffset).toBeCloseTo(29.5);
  expect(collageView.tilt + byName.youtube.tiltOffset).toBeCloseTo(19.4);
  for (const [name, pin] of Object.entries(byName)) {
    if (name !== 'youtube') expect([pin.yawOffset, pin.tiltOffset]).toEqual([0, 0]);
  }
  expect(byName.microsoft.left).toBeCloseTo(0.192, 2);
  expect(byName.microsoft.angle).toBe(10);
  expect(byName.meta.top).toBeLessThan(byName.microsoft.top);
  expect(byName.google.left).toBeGreaterThan(0.85);
  expect(byName.rainbow.left).toBeLessThan(byName.youtube.left);
  expect(byName.figma.top).toBeGreaterThan(byName.tux.top);
  expect(byName.amazon.top).toBeCloseTo(byName.spotify.top, 2);
  expect(byName.amazon.left).toBeLessThan(byName.spotify.left);
  arrangePins(pins, 0.52);
  expect(arrangePins(pins, 773 / 702)).toEqual(layout);
});

it('hides a single pin before its first frame and leaves it at rest when stopped', async () => {
  const board = document.createElement('div');
  board.style.cssText = 'position:relative;width:400px;height:300px';
  board.innerHTML =
    '<span style="position:absolute;left:100px;top:50px;width:200px;height:200px"></span><div></div>';
  document.body.append(board);
  const pin = board.querySelector('span')!;
  const turn = vi.fn();
  const scale = () => new DOMMatrix(getComputedStyle(pin).transform).a;
  try {
    const stop = animatePinBurst(board, new Map([[0, turn]]))!;
    // Checked synchronously: one frame at full size would flash.
    expect(scale()).toBe(0);
    await vi.waitFor(() => expect(scale()).toBeGreaterThan(0.2), { timeout: 3000 });
    expect(turn.mock.calls.some(([degrees]) => degrees > 5)).toBe(true);
    stop();
    expect(scale()).toBe(1);
    expect(turn).toHaveBeenLastCalledWith(0);
    expect(pin.getAnimations()).toHaveLength(0);
  } finally {
    board.remove();
  }
});
