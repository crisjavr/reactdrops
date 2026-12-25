import { fireEvent, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import {
  EnamelBadge,
  enamelBadgeDefaults,
  useEnamelBadgeCache,
} from '../packages/components/src/enamel-badge';
import {
  bakeBadge,
  cutMatte,
  dividerRadius,
  prepareLogo,
  readLogo,
} from '../packages/components/src/enamel-badge/enamel-material';
import chrome from '../packages/catalog-ui/src/assets/enamel-badge/chrome.svg';
import { badgeExamples } from '../packages/catalog-ui/src/enamel-badge-examples';
import metadata from '../packages/catalog-data/src/components/enamel-badge.json';

const logo =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="38" fill="none" stroke="red" stroke-width="14"/></svg>',
  );
const frame = () => new Promise(requestAnimationFrame);
const pixel = (canvas: HTMLCanvasElement, x = 0.5, y = 0.5) =>
  canvas.getContext('2d')!.getImageData(canvas.width * x, canvas.height * y, 1, 1).data;
it('keeps the controls and the renderer in sync', () => {
  expect(Object.fromEntries(metadata.controls.map((c) => [c.name, c.defaultValue]))).toEqual(
    enamelBadgeDefaults,
  );
});
it('removes the connected matte while retaining enclosed whites', () => {
  const image = new ImageData(5, 5);
  image.data.fill(255);
  for (let i of [6, 7, 8, 11, 13, 16, 17, 18]) image.data[i * 4] = 0;
  cutMatte(image, 'keep');
  expect(image.data[3]).toBe(255);
  cutMatte(image, 'auto');
  expect(image.data[3]).toBe(0);
  expect(image.data[12 * 4 + 3]).toBe(255);
});
it('preserves the silhouette, hole and red enamel in both modes', async () => {
  const { getByRole, rerender } = render(
    <EnamelBadge logo={logo} alt="Ring" mode="2d" rotation={0} />,
  );
  const canvas = getByRole('img', { name: 'Ring' }) as HTMLCanvasElement;
  await waitFor(() => expect(pixel(canvas, 0.86)[0]).toBeGreaterThan(200));
  expect(pixel(canvas, 0.86)[1]).toBeLessThan(60);
  expect(pixel(canvas)[3]).toBe(0);
  expect(pixel(canvas, 0, 0)[3]).toBe(0);
  const flat = canvas.toDataURL();
  rerender(<EnamelBadge logo={logo} alt="Ring" mode="3d" rotation={0} />);
  await frame();
  expect(canvas.toDataURL()).not.toEqual(flat);
  expect(pixel(canvas)[3]).toBe(0);
});
it('rotates only on drag, reuses textures and keeps the released angle at rest', async () => {
  const changed = vi.fn();
  const ready = vi.fn();
  const { getByRole, rerender } = render(
    <EnamelBadge logo={badgeExamples.tux} alt="Pin" onViewChange={changed} onReady={ready} />,
  );
  const canvas = getByRole('img') as HTMLCanvasElement;
  await waitFor(() => expect(canvas.style.cursor).toBe('grab'));
  const capture = vi.spyOn(canvas, 'setPointerCapture').mockImplementation(() => {});
  const draw = vi.spyOn(canvas.getContext('2d')!, 'drawImage');
  const read = vi.spyOn(CanvasRenderingContext2D.prototype, 'getImageData');
  const box = canvas.getBoundingClientRect();
  const pointer = {
    pointerId: 12,
    isPrimary: true,
    button: 0,
    clientX: box.left + box.width / 2,
    clientY: box.top + box.height / 2,
  };
  const move = () =>
    fireEvent.pointerMove(canvas, {
      ...pointer,
      clientX: pointer.clientX + 110,
      clientY: pointer.clientY + 11,
    });
  try {
    const before = canvas.toDataURL();
    move();
    await frame();
    expect(draw).not.toHaveBeenCalled();
    fireEvent.pointerDown(canvas, pointer);
    expect(capture).toHaveBeenCalledWith(12);
    expect(canvas.style.cursor).toBe('grabbing');
    fireEvent.pointerMove(canvas, { ...pointer, pointerId: 13, clientX: 100 });
    await frame();
    expect(draw).not.toHaveBeenCalled();
    move();
    await frame();
    expect(draw).toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas, pointer);
    await frame();
    expect(changed).toHaveBeenCalledOnce();
    expect(canvas.style.cursor).toBe('grab');
    const after = ready.mock.calls[0][1](canvas.height).toDataURL();
    expect(after !== before).toBe(true);
    await waitFor(() => expect(canvas.toDataURL() === after).toBe(true));
    draw.mockClear();
    fireEvent.pointerLeave(canvas, pointer);
    fireEvent.pointerMove(canvas, pointer);
    await frame();
    expect(draw).not.toHaveBeenCalled();
    expect(canvas.toDataURL() === after).toBe(true);
    for (const props of [{ mode: '2d' as const }, { interactive: false }]) {
      rerender(<EnamelBadge logo={badgeExamples.tux} alt="Pin" {...props} />);
      await frame();
      expect(canvas.style.touchAction).toBe('');
      fireEvent.pointerDown(canvas, pointer);
      move();
      fireEvent.pointerUp(canvas, pointer);
      expect(capture).toHaveBeenCalledOnce();
    }
  } finally {
    read.mockRestore();
    draw.mockRestore();
    capture.mockRestore();
  }
});

it('updates two large badges independently across worker transfers and logo changes', async () => {
  const view = (one: string, finish: 'gold' | 'silver') => (
    <>
      <EnamelBadge style={{ width: 448 }} logo={one} alt="First" finish={finish} />
      <EnamelBadge style={{ width: 448 }} logo={badgeExamples.tux} alt="Second" />
    </>
  );
  const { getByRole, rerender } = render(view(logo, 'silver'));
  const first = getByRole('img', { name: 'First' }) as HTMLCanvasElement;
  const second = getByRole('img', { name: 'Second' }) as HTMLCanvasElement;
  await waitFor(() => expect(pixel(first, 0.86)[0]).toBeGreaterThan(200));
  await waitFor(() => expect(pixel(second)[3]).toBe(255));
  const initial = first.toDataURL();
  const untouched = second.toDataURL();
  rerender(view(logo, 'gold'));
  await waitFor(() => expect(first.toDataURL() !== initial).toBe(true));
  expect(second.toDataURL() === untouched).toBe(true);
  rerender(view(badgeExamples.tux, 'silver'));
  await waitFor(() => expect(pixel(first)[3]).toBe(255));
});
it('falls back to the original image on invalid artwork', async () => {
  const fail = vi.fn();
  const { container } = render(
    <EnamelBadge logo="data:image/png,invalid" alt="Fallback" onLogoError={fail} />,
  );
  await waitFor(() => expect(fail).toHaveBeenCalledOnce());
  expect(container.querySelector('img')).toHaveAttribute('alt', 'Fallback');
});

it('keeps the resting 3D projection when reduced motion is requested', async () => {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  const original = window.matchMedia.bind(window);
  const media = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((value) => (value === query.media ? query : original(value)));
  const preference = vi.spyOn(query, 'matches', 'get').mockReturnValue(true);
  try {
    const ready = vi.fn();
    const { getByRole } = render(<EnamelBadge alt="Still" logo={logo} onReady={ready} />);
    await waitFor(() => expect(ready).toHaveBeenCalledOnce());
    const canvas = getByRole('img') as HTMLCanvasElement;
    expect(ready.mock.calls[0][0] === canvas).toBe(true);
    const capture = ready.mock.calls[0][1](1024);
    expect(capture.height).toBe(1024);
    expect(capture.width).toBe(819);
    expect(pixel(capture)[3]).toBe(0);
    expect(pixel(capture, 0.8)[3]).toBe(255);
    const before = canvas.toDataURL();
    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX: 40,
      clientY: 45,
    });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    await frame();
    expect(canvas.toDataURL() === before).toBe(true);
  } finally {
    preference.mockRestore();
    media.mockRestore();
  }
});

it('renders a transparent PNG from a large logo when workers are unavailable', async () => {
  vi.stubGlobal('Worker', undefined);
  try {
    const ready = vi.fn();
    render(<EnamelBadge style={{ width: 410 }} logo={logo} onReady={ready} />);
    await waitFor(() => expect(ready).toHaveBeenCalledOnce());
    const canvas = ready.mock.calls[0][0] as HTMLCanvasElement;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    expect(blob?.type).toBe('image/png');
    expect(pixel(canvas)[3]).toBe(0);
    expect(pixel(canvas, 0.8)[3]).toBe(255);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('compiles and renders the WebGL studio with valid texture formats', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const image = new Image();
  image.src = logo;
  await image.decode();
  const renderer = uploadBadge(prepareLogo(readLogo(image, 384), 'auto'));
  expect(renderer).toBeDefined();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 300;
  expect(renderer!.draw(canvas, enamelBadgeDefaults, true)).toBe(true);
  expect(pixel(canvas)[3]).toEqual(0);
  expect(pixel(canvas, 0.8)[3]).toBe(255);
  renderer!.dispose();
});

it('reuses studio reflections across pins and restores the exact pose after a lateral turn', async () => {
  const ready = vi.fn();
  const { getByRole } = render(
    <EnamelBadge
      logo={badgeExamples.youtube}
      alt="Turning"
      onReady={ready}
      style={{ width: 125, aspectRatio: '1' }}
    />,
  );
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  const canvas = getByRole('img') as HTMLCanvasElement;
  const initial = canvas.toDataURL();
  const turn = ready.mock.calls[0][2];
  const bake = vi.spyOn(WebGL2RenderingContext.prototype, 'framebufferTexture2D');
  const blit = vi.spyOn(canvas.getContext('2d')!, 'drawImage');
  try {
    turn(90);
    await frame();
    expect(canvas.toDataURL() === initial).toBe(false);
    const source = blit.mock.calls.at(-1)![0] as HTMLCanvasElement;
    expect(source.width).toBe(canvas.width);
    expect(source.height).toBe(canvas.height);
    turn(0);
    await frame();
    expect(canvas.toDataURL() === initial).toBe(true);
    const second = vi.fn();
    render(<EnamelBadge logo={badgeExamples.google} onReady={second} />);
    await waitFor(() => expect(second).toHaveBeenCalledOnce());
    expect(bake).not.toHaveBeenCalled();
  } finally {
    blit.mockRestore();
    bake.mockRestore();
  }
});

it('keeps the pin upright at zero tilt, and removes the side wall and floor in 2D', async () => {
  const { badgeCamera } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 500;
  const view = (yaw: number, mode: '2d' | '3d') =>
    badgeCamera(canvas, { ...enamelBadgeDefaults, yaw, tilt: 0, mode }, 380, 440, 4, 460);
  const initial = badgeCamera(canvas, enamelBadgeDefaults, 380, 440, 4, 460);
  // The default pose exposes both the right edge and the bottom of the pin.
  expect(initial.dx).toBeCloseTo(-10, 0);
  expect(initial.dy).toBeCloseTo(-10, 0);
  expect(initial.c / initial.d).toBeCloseTo(-0.109, 2);
  const left = view(-40, '3d');
  const right = view(40, '3d');
  expect(left.dx).toBeLessThan(0);
  expect(right.dx).toBe(-left.dx);
  expect(Math.abs(left.dy)).toBe(0);
  expect(left.d).toBe(1);
  expect(left.b).toBe(0);
  expect(view(40, '2d')).toEqual(view(-40, '2d'));
  expect(view(40, '2d').depth).toBe(0);

  const { getByRole, rerender } = render(<EnamelBadge logo={badgeExamples.rainbow} alt="Apple" />);
  const pin = getByRole('img') as HTMLCanvasElement;
  await waitFor(() => expect(pixel(pin)[3]).toBe(255));
  expect(pin.width / pin.height).toBeCloseTo(0.8, 2);
  expect(pin.parentElement!.querySelector('[aria-hidden="true"]')).toBeNull();
  rerender(<EnamelBadge logo={badgeExamples.rainbow} alt="Apple" shadow />);
  expect(pin.parentElement!.querySelector('[aria-hidden="true"]')).toBeTruthy();
  rerender(<EnamelBadge logo={badgeExamples.rainbow} alt="Apple" mode="2d" />);
  await waitFor(() => expect(pin.width).toBe(pin.height));
  expect(pin.style.filter).toBe('none');
  expect(pin.parentElement!.querySelector('[aria-hidden="true"]')).toBeNull();
});

async function inspectLogo(src: string, resolution: number) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const prepared = prepareLogo(readLogo(image, resolution), 'auto');
  const { width, height, margin, wires, unit } = prepared;
  const index = (x: number, y: number) =>
    (margin + Math.floor(y * (height - 2 * margin))) * width +
    margin +
    Math.floor(x * (width - 2 * margin));
  expect(wires).toBeDefined();
  const seam = (x: number, y: number) => wires![index(x, y)] - dividerRadius(unit);
  return { prepared, index, seam };
}

it.each([384, 1024, 1536])(
  'keeps both Chrome circles and all three tangents continuous at %i px',
  async (resolution) => {
    const { prepared, index, seam } = await inspectLogo(chrome, resolution);
    let worstGap = -Infinity;
    let nearestHole = -Infinity;
    // Sample more densely than one pixel along both circles and every separator.
    for (let step = 0; step < resolution * 2; step++) {
      const t = step / (resolution * 2);
      const angle = t * Math.PI * 2;
      const x = Math.cos(angle),
        y = Math.sin(angle);
      for (const r of [12 / 48, 9.5 / 48]) {
        const u = 0.5 + x * r,
          v = 0.5 + y * r;
        worstGap = Math.max(worstGap, seam(u, v));
        nearestHole = Math.max(nearestHole, prepared.outline[index(u, v)]);
      }
      // Check that the ring still contains white enamel between its two borders.
      const mid = 10.75 / 48;
      worstGap = Math.max(worstGap, -seam(0.5 + mid * x, 0.5 + mid * y));
      for (let arm = 0; arm < 3; arm++) {
        const a = (arm * Math.PI * 2) / 3;
        const along = (t * Math.sqrt(3)) / 4;
        worstGap = Math.max(
          worstGap,
          seam(
            0.5 + along * Math.cos(a) + 0.25 * Math.sin(a),
            0.5 + along * Math.sin(a) - 0.25 * Math.cos(a),
          ),
        );
      }
    }
    expect(worstGap).toBeLessThan(0);
    expect(nearestHole).toBeLessThan(-0.23 * resolution);
  },
);

it.each([640, 1536])('joins Figma cells without pinholes or dents at %i px', async (resolution) => {
  const { prepared, seam, index } = await inspectLogo(badgeExamples.figma, resolution);
  for (const [x, y] of [
    [0.25, 1 / 3],
    [0.25, 2 / 3],
    [0.5, 0.5],
    [0.75, 1 / 3],
    [0.5, 1 / 3],
  ]) {
    expect(seam(x, y)).toBeLessThan(0);
  }
  // Same surface on both sides of the transition from a divider to an outer edge.
  const profile = [];
  for (let i = -6; i <= 6; i++) {
    profile.push(
      seam(
        0.5 - (1.2 * prepared.unit) / (prepared.width - 2 * prepared.margin),
        0.5 + (i * prepared.unit) / resolution,
      ),
    );
  }
  expect(Math.max(...profile) - Math.min(...profile)).toBeLessThan(1.5);
  expect(prepared.outline[index(0.56, 0.37)]).toBeGreaterThan(0);
});

it('keeps a blended join solid and respects the divider toggle in Canvas 2D', () => {
  const pixels = new ImageData(201, 100);
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 201; x++) {
      pixels.data.set(
        x < 100 ? [255, 0, 0, 255] : x === 100 ? [128, 0, 128, 190] : [0, 0, 255, 255],
        (y * 201 + x) * 4,
      );
    }
  const logo = prepareLogo(pixels, 'keep');
  const center = Math.floor(logo.height / 2) * logo.width + Math.floor(logo.width / 2);
  expect(logo.colors[4 * center + 3]).toBe(255);
  expect(logo.outline[center]).toBeLessThan(-48);
  const sample = (seams: boolean) => {
    const { face } = bakeBadge(logo, { ...enamelBadgeDefaults, seams });
    const ctx = face.getContext('2d');
    if (!ctx || !('getImageData' in ctx)) throw new Error('Expected 2D surface');
    return ctx.getImageData(Math.floor(face.width / 2), face.height / 2, 1, 1).data;
  };
  expect(sample(true)[1]).toBeGreaterThan(70);
  expect(sample(false)[1]).toBeLessThan(35);
});

it('keeps the exact logo colors inside a metal rim in the original style', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const pixels = new ImageData(200, 100);
  for (let i = 0; i < 200 * 100; i++)
    pixels.data.set(i % 200 < 100 ? [214, 40, 57, 255] : [29, 78, 216, 255], i * 4);
  const logo = prepareLogo(pixels, 'keep');
  expect(logo.wires).toBeDefined();
  const settings = { ...enamelBadgeDefaults, variant: 'original' as const };
  const gold = ({ data }: ImageData) => {
    let count = 0;
    for (let p = 0; p < data.length; p += 4)
      if (data[p + 3] > 250 && data[p] > data[p + 1] && data[p + 1] > data[p + 2] + 40) count++;
    return count;
  };

  // Canvas 2D: every source pixel survives, including the unmarked color join.
  const { face } = bakeBadge(logo, settings);
  const ctx = face.getContext('2d');
  if (!ctx || !('getImageData' in ctx)) throw new Error('Expected 2D surface');
  const baked = ctx.getImageData(0, 0, face.width, face.height);
  const left = (face.width - 200) / 2,
    top = (face.height - 100) / 2;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 200; x++) {
      const p = ((y + top) * face.width + x + left) * 4;
      const color = x < 100 ? [214, 40, 57, 255] : [29, 78, 216, 255];
      if (color.some((v, c) => baked.data[p + c] !== v))
        throw new Error(`Changed logo pixel at ${x}, ${y}: ${baked.data.slice(p, p + 4)}`);
    }
  expect(gold(baked)).toBeGreaterThan(200);

  // WebGL: the same colors at any angle, while the enamel style shades them.
  const renderer = uploadBadge(logo)!;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 400;
  const near = (x: number, color: number[]) =>
    color.every((v, c) => Math.abs(pixel(canvas, x)[c] - v) <= 1);
  try {
    for (const view of [
      { mode: '2d' as const },
      { yaw: 0, tilt: 0 },
      { yaw: -35, tilt: 0 },
      { yaw: 30, tilt: 25, seams: true, gloss: 1 },
    ]) {
      renderer.draw(canvas, { ...settings, ...view }, true);
      expect(near(0.35, [214, 40, 57, 255])).toBe(true);
      expect(near(0.65, [29, 78, 216, 255])).toBe(true);
      expect(gold(canvas.getContext('2d')!.getImageData(0, 0, 400, 400))).toBeGreaterThan(400);
    }
    renderer.draw(canvas, enamelBadgeDefaults, true);
    expect(near(0.35, [214, 40, 57, 255])).toBe(false);
  } finally {
    renderer.dispose();
  }
});

it('covers the pale edge of a removed white matte in the original style', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const prepare = async (size: number) => {
    const source = document.createElement('canvas');
    source.width = source.height = size;
    const ctx = source.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0a5a7d';
    ctx.arc(size / 2, size / 2, size * 0.367, 0, 7);
    ctx.fill();
    const image = new Image();
    image.src = source.toDataURL();
    await image.decode();
    return prepareLogo(readLogo(image, 1024), 'auto');
  };
  const logo = await prepare(300);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 600;
  // Count blends of the blue ink and white. A few remain where the ink meets a
  // bright reflection in the metal, however much of the edge is covered.
  const fringe = (halo: number) => {
    const renderer = uploadBadge({ ...logo, halo })!;
    const settings = { ...enamelBadgeDefaults, variant: 'original' as const, mode: '2d' as const };
    renderer.draw(canvas, settings, true);
    renderer.dispose();
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, 600, 600);
    let count = 0;
    for (let p = 0; p < data.length; p += 4)
      if (data[p] > 40 && data[p + 2] > data[p] + 25 && data[p + 2] > 140) count++;
    return count;
  };
  const exposed = fringe(0);
  expect(exposed).toBeGreaterThan(1000);
  expect(fringe(logo.halo)).toBeLessThan(exposed * 0.05);
  expect([...pixel(canvas)]).toEqual([10, 90, 125, 255]);
  // A sharp source gives up less of its edge than a small one scaled up.
  expect((await prepare(1500)).halo).toBeLessThan(logo.halo / 2);
  const transparent = new ImageData(50, 50);
  transparent.data.fill(255, 20 * 50 * 4, 30 * 50 * 4);
  expect(prepareLogo(transparent, 'auto').halo).toBe(0);
});

it.each(['2d', '3d'] as const)('limits high-contrast aliasing on Tux in %s', async (mode) => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const image = new Image();
  image.src = badgeExamples.tux;
  await image.decode();
  const renderer = uploadBadge(prepareLogo(readLogo(image, 1024), 'auto'))!;
  const canvas = document.createElement('canvas');
  const still = mode === '2d';
  canvas.width = still ? 520 : 480;
  canvas.height = still ? 460 : 600;
  const ctx = canvas.getContext('2d')!;
  const settings = { ...enamelBadgeDefaults, yaw: -40.6, tilt: -2.76, mode };
  try {
    // Compare a grid thumbnail to a downsampled 2x render. For motion,
    // compare the same angle with and without the resting quality pass.
    renderer.draw(canvas, settings, still);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const reference = document.createElement('canvas');
    reference.width = canvas.width * (still ? 2 : 1);
    reference.height = canvas.height * (still ? 2 : 1);
    renderer.draw(reference, settings, true);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(reference, 0, 0, canvas.width, canvas.height);
    const expected = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let visible = 0,
      outliers = 0;
    for (let p = 0; p < frame.length; p += 4) {
      if (!frame[p + 3] && !expected[p + 3]) continue;
      visible++;
      // Composite onto white before thresholding, including partial coverage.
      for (let c = 0; c < 3; c++) {
        const a = (255 - frame[p + c]) * frame[p + 3];
        const b = (255 - expected[p + c]) * expected[p + 3];
        if (Math.abs(a - b) > 32 * 255) {
          outliers++;
          break;
        }
      }
    }
    expect(visible).toBeGreaterThan(60000);
    expect(outliers / visible).toBeLessThan(0.0015);
  } finally {
    renderer.dispose();
  }
});

it('keeps the gold side reflection smooth at a steep turn', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const image = new Image();
  image.src = badgeExamples.tux;
  await image.decode();
  const renderer = uploadBadge(prepareLogo(readLogo(image, 1024), 'auto'))!;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 600;
  try {
    for (const settle of [false, true]) {
      expect(
        renderer.draw(
          canvas,
          { ...enamelBadgeDefaults, finish: 'gold', yaw: -63, tilt: 0 },
          settle,
        ),
      ).toBe(true);
      // A straight section of the wall by Tux's head. A broad highlight
      // should change gradually, without alternating dark and light rows.
      const { data, width, height } = canvas.getContext('2d')!.getImageData(262, 146, 12, 66);
      const stride = 4 * width;
      let variation = 0;
      let darkest = 255;
      let brightest = 0;
      for (let i = stride; i < data.length - stride; i += 4) {
        variation += Math.abs(2 * data[i] - data[i - stride] - data[i + stride]);
        darkest = Math.min(darkest, data[i]);
        brightest = Math.max(brightest, data[i]);
      }
      expect(brightest - darkest).toBeGreaterThan(20);
      expect(variation / (width * (height - 2))).toBeLessThan(3);
    }
  } finally {
    renderer.dispose();
  }
});

it('spends the sampling resolution on the visible artwork inside transparent margins', async () => {
  const image = new Image();
  image.src =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"><rect x="410" y="500" width="360" height="180" fill="blue"/></svg>',
    );
  await image.decode();
  const { width, height, margin } = prepareLogo(readLogo(image, 512), 'auto');
  const inkWidth = width - 2 * margin;
  expect(inkWidth).toBeGreaterThan(480);
  expect(inkWidth / (height - 2 * margin)).toBeCloseTo(2, 1);
});

it('keeps the lip smooth on a stair-stepped diagonal beside a genuine color divider', () => {
  const image = new ImageData(512, 384);
  for (let x = 0; x < 512; x++) {
    // Periodic one-pixel steps and a dark antialiased fringe on an otherwise straight edge.
    const top = Math.floor(x / 2) + (x % 8 < 4 ? 0 : 1);
    for (let y = top; y < 384; y++) {
      const rgba =
        x >= 384 ? [240, 40, 50, 255] : y === top ? [20, 70, 110, 180] : [80, 165, 220, 255];
      image.data.set(rgba, (y * 512 + x) * 4);
    }
  }
  const { width, margin, outline, wires, unit } = prepareLogo(image, 'keep');
  const at = (x: number, y: number) => (margin + y) * width + margin + x;
  const distances = [],
    lip = [];
  for (let x = 40; x < 340; x += 2) {
    const i = at(x, x / 2 + 5);
    distances.push(outline[i]);
    lip.push(wires![i]);
  }
  expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(0.15);
  expect(Math.max(...lip) - Math.min(...lip)).toBeLessThan(0.15);
  expect(Math.min(...lip)).toBeGreaterThan(dividerRadius(unit));
  expect(wires![at(384, 300)]).toBeLessThan(dividerRadius(unit));
});

it('does not turn a shadow across a continuous gradient into a metal divider', () => {
  const image = new ImageData(400, 240);
  for (let y = 0; y < 240; y++)
    for (let x = 0; x < 400; x++) {
      const shade = Math.floor(x / 3) - (x >= 200 ? 48 : 0);
      image.data.set([50 + shade, 100 + shade, 155 + shade, 255], (y * 400 + x) * 4);
    }
  expect(prepareLogo(image, 'keep').wires?.length).toBeUndefined();
});

it('retains a low-contrast split between two solid fills', () => {
  const image = new ImageData(200, 100);
  for (let i = 0; i < 20000; i++) {
    const v = i % 200 < 100 ? 100 : 148;
    image.data.set([v, v, v, 255], i * 4);
  }
  const { width, margin, wires, unit } = prepareLogo(image, 'keep');
  expect(wires?.[(margin + 50) * width + margin + 100]).toBeLessThan(dividerRadius(unit));
});

it('holds the camera scale through a full turn and the switch to 2D', async () => {
  const { badgeCamera } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 500;
  const angle = (yaw: number, tilt: number, mode: '2d' | '3d' = '3d') =>
    badgeCamera(canvas, { ...enamelBadgeDefaults, yaw, tilt, mode }, 380, 440, 4, 508);
  const scale = angle(0, 0).pixel;
  for (let yaw = -360; yaw <= 360; yaw += 15) {
    for (let tilt = -180; tilt <= 180; tilt += 15) {
      expect(angle(yaw, tilt).pixel).toBe(scale);
    }
  }
  canvas.height = 400;
  expect(angle(0, 0, '2d').pixel).toBe(scale);
});

it('renders both metal edges and the reverse before returning to the original face', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const image = new Image();
  image.src = badgeExamples.google;
  await image.decode();
  const gpu = uploadBadge(prepareLogo(readLogo(image, 512), 'auto'))!;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 300;
  const draw = (yaw: number, tilt = 0) => {
    expect(gpu.draw(canvas, { ...enamelBadgeDefaults, yaw, tilt }, true)).toBe(true);
    return canvas.toDataURL();
  };
  try {
    const front = draw(0);
    for (const angle of [89, 90, 91, 270, -90]) {
      draw(angle);
      expect(pixel(canvas)[3]).toBe(255);
      expect(pixel(canvas, 0.8, 0.5)[3]).toBe(0);
      draw(0, angle);
      expect(pixel(canvas)[3]).toBe(255);
      expect(pixel(canvas, 0.5, 0.8)[3]).toBe(0);
    }
    draw(180);
    const back = pixel(canvas, 0.17, 0.5);
    expect(back[3]).toBe(255);
    expect(back[0]).toBeGreaterThan(back[2]);
    expect(draw(360) === front).toBe(true);
    expect(draw(0, -360) === front).toBe(true);
  } finally {
    gpu.dispose();
  }
});

it('continues a touch turn through the back and stops on lost capture', async () => {
  const changed = vi.fn();
  const { getByRole } = render(
    <EnamelBadge
      logo={badgeExamples.google}
      alt="Google"
      yaw={150}
      tilt={0}
      onViewChange={changed}
    />,
  );
  const canvas = getByRole('img') as HTMLCanvasElement;
  await waitFor(() => expect(canvas.style.touchAction).toBe('none'));
  const capture = vi.spyOn(canvas, 'setPointerCapture').mockImplementation(() => {});
  const box = canvas.getBoundingClientRect();
  const pointer = {
    pointerType: 'touch',
    pointerId: 7,
    isPrimary: true,
    button: 0,
    clientX: box.left + box.width / 2,
    clientY: box.top + box.height / 2,
  };
  const dx = canvas.getBoundingClientRect().width / 4;
  try {
    fireEvent.pointerDown(canvas, pointer);
    fireEvent.pointerMove(canvas, { ...pointer, clientX: pointer.clientX + dx });
    fireEvent.lostPointerCapture(canvas, pointer);
    expect(changed).toHaveBeenLastCalledWith({ yaw: -150, tilt: 0, rotation: 0 });
    expect(canvas.style.cursor).toBe('grab');
    fireEvent.pointerMove(canvas, pointer);
    fireEvent.pointerDown(canvas, pointer);
    fireEvent.pointerMove(canvas, {
      ...pointer,
      clientX: pointer.clientX + dx,
      clientY: pointer.clientY - dx,
    });
    fireEvent.pointerUp(canvas, pointer);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenLastCalledWith({ yaw: -90, tilt: 60, rotation: 0 });
  } finally {
    capture.mockRestore();
  }
});

it('keeps a curved touch drag in 3D without rolling the pin, even across corners', async () => {
  const changed = vi.fn();
  const { getByRole } = render(
    <EnamelBadge
      logo={badgeExamples.figma}
      alt="Figma"
      yaw={-40}
      tilt={0}
      rotation={12}
      onViewChange={changed}
    />,
  );
  const canvas = getByRole('img') as HTMLCanvasElement;
  await waitFor(() => expect(canvas.style.touchAction).toBe('none'));
  const capture = vi.spyOn(canvas, 'setPointerCapture').mockImplementation(() => {});
  const box = canvas.getBoundingClientRect();
  const at = (x: number, y: number) => ({
    pointerType: 'touch',
    pointerId: 4,
    isPrimary: true,
    button: 0,
    clientX: box.left + box.width * (0.5 + x),
    clientY: box.top + box.height / 2 + box.width * y,
  });
  try {
    for (const x of [0, 0.38]) {
      fireEvent.pointerDown(canvas, at(x, 0));
      fireEvent.pointerMove(canvas, at(0.4, 0.2));
      fireEvent.pointerMove(canvas, { ...at(x - 0.25, -0.125), shiftKey: true });
      fireEvent.pointerUp(canvas, at(x - 0.25, -0.125));
    }
    expect(changed.mock.calls.map(([view]) => view)).toEqual([
      { rotation: 12, yaw: -100, tilt: 30 },
      { rotation: 12, yaw: -160, tilt: 60 },
    ]);
  } finally {
    capture.mockRestore();
  }
});

it.each(['spin', 'shift'] as const)(
  'straightens the pin via %s without changing its 3D view',
  async (gesture) => {
    const changed = vi.fn();
    const { getByRole } = render(
      <EnamelBadge
        logo={badgeExamples.youtube}
        alt="YouTube"
        rotation={14}
        dragMode={gesture === 'spin' ? 'spin' : 'orbit'}
        onViewChange={changed}
        style={{ width: 180 }}
      />,
    );
    const canvas = getByRole('img') as HTMLCanvasElement;
    await waitFor(() => expect(canvas.style.touchAction).toBe('none'));
    const capture = vi.spyOn(canvas, 'setPointerCapture').mockImplementation(() => {});
    const box = canvas.getBoundingClientRect();
    const at = (degrees: number, radius = 70) => ({
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: gesture === 'spin' ? 'touch' : 'mouse',
      clientX: box.left + box.width / 2 + radius * Math.cos((degrees * Math.PI) / 180),
      clientY: box.top + box.height / 2 + radius * Math.sin((degrees * Math.PI) / 180),
    });
    const down = (degrees: number) =>
      fireEvent.pointerDown(canvas, { ...at(degrees), shiftKey: gesture === 'shift' });
    try {
      const { yaw, tilt } = enamelBadgeDefaults;
      down(0);
      fireEvent.pointerMove(canvas, at(-13));
      fireEvent.pointerUp(canvas, at(-13));
      expect(changed).toHaveBeenLastCalledWith({ yaw, tilt, rotation: 0 });

      // Clockwise over the angle seam, then counter-clockwise.
      down(170);
      for (const angle of [179, -179, -150, -100]) fireEvent.pointerMove(canvas, at(angle));
      fireEvent.pointerUp(canvas, at(-100));
      expect(changed.mock.lastCall![0].rotation).toBeCloseTo(90);
      down(90);
      fireEvent.pointerMove(canvas, at(0));
      fireEvent.pointerUp(canvas, at(0));
      expect(changed).toHaveBeenLastCalledWith({ yaw, tilt, rotation: 0 });

      // A radial drag through the middle must not flip the artwork.
      down(0);
      fireEvent.pointerMove(canvas, at(0, 35));
      fireEvent.pointerMove(canvas, at(180, 35));
      fireEvent.pointerMove(canvas, at(0, 0));
      fireEvent.pointerMove(canvas, at(90));
      fireEvent.pointerUp(canvas, at(90));
      expect(changed).toHaveBeenCalledTimes(3);
      down(0);
      for (const angle of [90, 180, 270, 360, 405]) fireEvent.pointerMove(canvas, at(angle));
      fireEvent.pointerUp(canvas, at(405));
      expect(changed.mock.lastCall![0].rotation).toBeCloseTo(45);
      down(45);
      for (const angle of [-45, -135, -225, -315, -360]) fireEvent.pointerMove(canvas, at(angle));
      fireEvent.pointerUp(canvas, at(-360));
      expect(changed).toHaveBeenLastCalledWith({ yaw, tilt, rotation: 0 });
    } finally {
      capture.mockRestore();
    }
  },
);

it('defaults to 3D orbit and offers only orbit and spin', () => {
  expect(enamelBadgeDefaults.mode).toBe('3d');
  expect(enamelBadgeDefaults.dragMode).toBe('orbit');
  expect(metadata.controls.find((c) => c.name === 'dragMode')?.options).toEqual(['orbit', 'spin']);
});

it('keeps the entire moving surface at full resolution even after a slow draw', async () => {
  const { uploadBadge } = await import('../packages/components/src/enamel-badge/enamel-studio');
  const image = new Image();
  image.src = badgeExamples.youtube;
  await image.decode();
  const gpu = uploadBadge(prepareLogo(readLogo(image, 512), 'auto'))!;
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 1000;
  const copy = vi.spyOn(canvas.getContext('2d')!, 'drawImage');
  const sourceWidth = () => (copy.mock.lastCall![0] as HTMLCanvasElement).width;
  // Simulate a slow GPU without relying on the host's frame rate.
  const clock = vi.spyOn(performance, 'now');
  let time = 0;
  try {
    clock.mockImplementation(() => (time += 120));
    gpu.draw(canvas, enamelBadgeDefaults, true);
    expect(sourceWidth()).toBe(800);
    const full = canvas.toDataURL();
    gpu.draw(canvas, enamelBadgeDefaults, false);
    expect(sourceWidth()).toBe(800);
    expect((copy.mock.lastCall![0] as HTMLCanvasElement).height).toBe(1000);
    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(1000);
    gpu.draw(canvas, enamelBadgeDefaults, true);
    expect(sourceWidth()).toBe(800);
    expect(canvas.toDataURL() === full).toBe(true);
  } finally {
    clock.mockRestore();
    copy.mockRestore();
    gpu.dispose();
  }
});

it('renders mixed poses in one atlas with the same pixels as independent draws', async () => {
  const { drawTiles, uploadBadge } =
    await import('../packages/components/src/enamel-badge/enamel-studio');
  const tiles: Parameters<typeof drawTiles>[0] = [];
  const pins = await Promise.all(
    [badgeExamples.youtube, badgeExamples.tux, badgeExamples.google, badgeExamples.meta].map(
      async (src, i) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const gpu = uploadBadge(prepareLogo(readLogo(image, 384), 'auto'))!;
        const canvas = document.createElement('canvas');
        canvas.width = 173 + i * 13;
        canvas.height = 194 - i * 5;
        const settings = { ...enamelBadgeDefaults, yaw: [-39, 89, 166, 21][i], rotation: i * 7 };
        gpu.draw(canvas, settings, i % 2 === 0);
        const expected = canvas.toDataURL();
        canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
        return { gpu, canvas, settings, expected };
      },
    ),
  );
  try {
    pins.forEach(({ gpu, canvas, settings }, i) => gpu.draw(canvas, settings, i % 2 === 0, tiles));
    expect(tiles).toHaveLength(4);
    drawTiles(tiles);
    for (const { canvas, expected } of pins) expect(canvas.toDataURL() === expected).toBe(true);
  } finally {
    pins.forEach(({ gpu }) => gpu.dispose());
  }
});

it('reuses idle textures by logo, resolution and background and releases them with the page', async () => {
  const ready = vi.fn();
  function Preview({ visible = true, width = 110, remove = false }) {
    const cache = useEnamelBadgeCache();
    return visible ? (
      <EnamelBadge
        cache={cache}
        logo={logo}
        style={{ width }}
        onReady={ready}
        background={remove ? 'remove' : 'keep'}
      />
    ) : null;
  }
  const { rerender, unmount } = render(<Preview />);
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  const first = ready.mock.calls[0][0].toDataURL();
  const uploads = vi.spyOn(WebGL2RenderingContext.prototype, 'texImage2D');
  const release = vi.spyOn(WebGL2RenderingContext.prototype, 'deleteTexture');
  try {
    rerender(<Preview visible={false} />);
    rerender(<Preview />);
    await waitFor(() => expect(ready).toHaveBeenCalledTimes(2));
    expect(ready.mock.calls[1][0].toDataURL() === first).toBe(true);
    expect(uploads).not.toHaveBeenCalled();
    rerender(<Preview remove />);
    await waitFor(() => expect(uploads).toHaveBeenCalledTimes(2));
    rerender(<Preview remove width={184} />);
    await waitFor(() => expect(uploads).toHaveBeenCalledTimes(4));
    unmount();
    expect(release).toHaveBeenCalledTimes(6);
  } finally {
    uploads.mockRestore();
    release.mockRestore();
  }
});

it('does not retain a texture pair exceeding the idle memory budget', async () => {
  const ready = vi.fn();
  function Preview({ visible }: { visible: boolean }) {
    const cache = useEnamelBadgeCache(1024);
    return visible ? (
      <EnamelBadge cache={cache} logo={logo} onReady={ready} style={{ width: 110 }} />
    ) : null;
  }
  const { rerender } = render(<Preview visible />);
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  const release = vi.spyOn(WebGL2RenderingContext.prototype, 'deleteTexture');
  try {
    rerender(<Preview visible={false} />);
    expect(release).toHaveBeenCalledTimes(2);
  } finally {
    release.mockRestore();
  }
});

it('attaches the clutch to solid metal and leaves cutouts clear', async () => {
  const { pinMount, pinRadius } =
    await import('../packages/components/src/enamel-badge/enamel-material');
  const image = new Image();
  image.src = logo;
  await image.decode();
  const ring = prepareLogo(readLogo(image, 384), 'auto');
  const mount = pinMount(ring);
  expect(mount.y).toBeLessThan(0);
  expect(mount.clearance).toBeGreaterThan(5 * ring.unit);
  expect(pinRadius(mount, ring.unit, 0)).toBeLessThan(mount.clearance);
});

it('removes and restores the clutch at the same pose, including in captures', async () => {
  const ready = vi.fn();
  const badge = (pinBack: boolean, yaw: number, mode: '2d' | '3d' = '3d') => (
    <EnamelBadge
      logo={badgeExamples.youtube}
      pinBack={pinBack}
      yaw={yaw}
      tilt={0}
      mode={mode}
      style={{ width: 200 }}
      onReady={ready}
    />
  );
  const { rerender } = render(badge(true, 180));
  await waitFor(() => expect(ready).toHaveBeenCalledOnce());
  const [canvas, capture] = ready.mock.calls[0] as [
    HTMLCanvasElement,
    (size: number) => HTMLCanvasElement,
  ];
  const rear = canvas.toDataURL();
  const png = capture(320).toDataURL();
  rerender(badge(false, 180));
  await waitFor(() => expect(canvas.toDataURL() === rear).toBe(false));
  expect(capture(320).toDataURL() === png).toBe(false);
  rerender(badge(true, 180));
  await waitFor(() => expect(canvas.toDataURL() === rear).toBe(true));
  expect(capture(320).toDataURL() === png).toBe(true);
  for (const [yaw, mode] of [
    [90, '3d'],
    [0, '3d'],
    [180, '2d'],
  ] as const) {
    rerender(badge(true, yaw, mode));
    await frame();
    const withPin = capture(320).toDataURL();
    rerender(badge(false, yaw, mode));
    await frame();
    expect(capture(320).toDataURL() === withPin).toBe(yaw !== 90);
  }
  expect(ready).toHaveBeenCalledOnce();
});
