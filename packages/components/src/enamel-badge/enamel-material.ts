export type BadgeFinish = 'silver' | 'gold' | 'copper' | 'gunmetal';
export type BadgeBackground = 'auto' | 'keep' | 'remove';

export interface BadgeMaterial {
  finish: BadgeFinish;
  backing: string;
  padding: number;
  rim: number;
  seams: boolean;
  gloss: number;
}

export const clamp = (n: number, max = 1, min = 0) => Math.min(max, Math.max(min, n));

// Flood only the matte connected to the frame. Enclosed areas of the same
// color (e.g. white eyes on a white background) belong to the artwork.
export function cutMatte({ data, width, height }: ImageData, mode: BadgeBackground) {
  if (mode === 'keep') return;
  const count = width * height;
  const [r, g, b] = data;
  if (data[3] < 250) return;
  function difference(p: number) {
    return Math.max(Math.abs(data[p] - r), Math.abs(data[p + 1] - g), Math.abs(data[p + 2] - b));
  }
  if (
    mode === 'auto' &&
    [width - 1, count - width, count - 1].some(
      (i) => data[i * 4 + 3] < 250 || difference(i * 4) > 16,
    )
  )
    return;
  const queue = new Int32Array(count);
  let end = 0;
  function visit(i: number) {
    const p = i * 4;
    if (data[p + 3] && difference(p) < 34) {
      data[p + 3] = 0;
      queue[end++] = i;
    }
  }
  visit(0);
  for (let k = 0; k < end; k++) {
    const i = queue[k];
    if (i % width) visit(i - 1);
    if ((i + 1) % width) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i + width < count) visit(i + width);
  }
  if (end === count) for (let i = 3; i < data.length; i += 4) data[i] = 255;
}

// Exact Euclidean distance from binary seeds. Carry the nearest seed's
// subpixel correction through both passes. All scans stay in row order.
function distance(field: Float32Array, width: number, height: number, offsets?: Float32Array) {
  // Nearest seed above or below in the same column.
  for (let i = width; i < field.length; i++) {
    if (field[i] === 0) continue;
    field[i] = field[i - width] + 1;
    if (offsets) offsets[i] = offsets[i - width];
  }
  for (let i = field.length - width - 1; i >= 0; i--) {
    if (field[i] <= field[i + width] + 1) continue;
    field[i] = field[i + width] + 1;
    if (offsets) offsets[i] = offsets[i + width];
  }

  // Lower envelope of squared distances along each row. Skip columns
  // without a seed and keep just the sites that own a nonempty interval.
  const sites = new Int32Array(width);
  const breaks = new Float64Array(width);
  const f = new Float32Array(width);
  const shift = offsets && new Float32Array(width);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let k = -1;
    for (let x = 0; x < width; x++) {
      const d = field[row + x];
      if (d >= 1e8) continue;
      // Inside a run of seeds, only its endpoints can win outside the run.
      if (d === 0 && x > 0 && x + 1 < width && field[row + x - 1] === 0 && field[row + x + 1] === 0)
        continue;
      f[x] = d * d;
      if (shift && offsets) shift[x] = offsets[row + x];
      let cross = -Infinity;
      while (k >= 0) {
        const j = sites[k];
        cross = (f[x] - f[j]) / (2 * (x - j)) + (x + j) * 0.5;
        if (cross > breaks[k]) break;
        k--;
      }
      sites[++k] = x;
      breaks[k] = cross;
    }
    let active = 0;
    for (let x = 0; x < width; x++) {
      if (field[row + x] === 0) continue;
      while (active < k && breaks[active + 1] < x) active++;
      const j = sites[active];
      if (shift && offsets) offsets[row + x] = shift[j];
      field[row + x] = Math.sqrt((x - j) * (x - j) + f[j]);
    }
  }
}

function surface(width: number, height: number) {
  if (typeof OffscreenCanvas !== 'undefined')
    return new OffscreenCanvas(width, height).getContext('2d')!;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

function inkBounds(pixels: ImageData) {
  const { width: w, height: h } = pixels;
  const rgba = pixels.data;
  let opacity = 0;
  let left = w,
    top = h,
    right = -1,
    bottom = -1;
  for (let y = 0; y < h; y++) {
    const start = y * w * 4 + 3;
    let x = 0;
    while (x < w && rgba[start + x * 4] < 24) x++;
    if (x === w) continue;
    let last = w - 1;
    while (last > x && rgba[start + last * 4] < 24) last--;
    left = Math.min(x, left);
    right = Math.max(last, right);
    top = Math.min(y, top);
    bottom = y;
    // Once a fully opaque pixel was found, only the two ends matter.
    for (; opacity < 255 && x <= last; x++) opacity = Math.max(opacity, rgba[start + x * 4]);
  }
  return { left, right, top, bottom, opacity };
}

export function readLogo(image: HTMLImageElement, resolution: number) {
  const scale = resolution / Math.max(image.naturalWidth, image.naturalHeight);
  const w = Math.max(1, Math.round(image.naturalWidth * scale));
  const h = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = surface(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  // If transparent margins consume the sample budget, redraw from the
  // original with two pixels of clearance for antialiasing and matte detection.
  const { left, right, top, bottom } = inkBounds(pixels);
  if (right < left) return pixels;
  const guard = 2;
  const cropWidth = right - left + 1 + guard * 2,
    cropHeight = bottom - top + 1 + guard * 2;
  const zoom = resolution / Math.max(cropWidth, cropHeight);
  if (zoom < 1.1) return pixels;
  const width = Math.max(1, Math.round(cropWidth * zoom)),
    height = Math.max(1, Math.round(cropHeight * zoom));
  const cropped = surface(width, height);
  cropped.imageSmoothingQuality = 'high';
  cropped.drawImage(image, (guard - left) * zoom, (guard - top) * zoom, w * zoom, h * zoom);
  return cropped.getImageData(0, 0, width, height);
}

// Keep only the last kernel's worth of rows. Each source row has already
// been read by the time its filtered result is written back in place.
function smooth(field: Float32Array, width: number, height: number, r: number) {
  const count = 2 * r + 1;
  const weight = 1 / (count * count);
  const rows = new Float64Array(count * width);
  const sums = new Float64Array(width);
  for (let y = 0; y < height; y++) {
    const start = y * width;
    const row = (y % count) * width;
    let sum = 0;
    for (let i = 0; i < 2 * r; i++) sum += field[start + i];
    for (let x = r; x < width - r; x++) {
      sum += field[start + x + r];
      sums[x] += sum - rows[row + x];
      rows[row + x] = sum;
      sum -= field[start + x - r];
    }
    if (y < count - 1) continue;
    const target = (y - r) * width;
    for (let x = r; x < width - r; x++) field[target + x] = sums[x] * weight;
  }
}

// A straight edge has an affine signed distance map. Average that map
// over a wider neighborhood where it agrees with the local contour.
// Measure disagreement over a neighborhood too, so the blend itself
// doesn't introduce a kink next to a corner or a narrow gap.
function refineContour(
  field: Float32Array,
  error: Float32Array,
  broad: Float32Array,
  width: number,
  height: number,
  unit: number,
) {
  const r = Math.max(2, Math.round(unit * 1.2));
  smooth(broad, width, height, r);
  smooth(broad, width, height, r);
  for (let i = 0; i < field.length; i++) error[i] = (broad[i] - field[i]) ** 2;
  const radius = Math.max(2, Math.round(unit * 0.9));
  smooth(error, width, height, radius);
  smooth(error, width, height, radius);
  const tolerance = Math.max(0.5, unit * 0.12);
  const low = tolerance * tolerance;
  const high = 4 * low;
  for (let i = 0; i < field.length; i++) {
    if (error[i] <= low) {
      field[i] = broad[i];
      continue;
    }
    if (error[i] >= high) continue;
    const t = 2 - Math.sqrt(error[i]) / tolerance;
    field[i] += (broad[i] - field[i]) * t * t * (3 - 2 * t);
  }
}

// Adjacent antialiased paths can leave a translucent hairline even when
// their edges coincide. Only bridge partial coverage between solid fills.
function enclosed(data: Uint8ClampedArray, p: number, stride: number) {
  return (
    (data[p - stride] === 255 || data[p - 2 * stride] === 255) &&
    (data[p + stride] === 255 || data[p + 2 * stride] === 255)
  );
}

function contrast(data: Uint8ClampedArray, p: number, q: number) {
  return Math.max(
    Math.abs(data[p] - data[q]),
    Math.abs(data[p + 1] - data[q + 1]),
    Math.abs(data[p + 2] - data[q + 2]),
  );
}

// Classify a transition by the colors on both sides, beyond the
// antialiased pixel pair. A shadow mostly changes brightness, while a
// new enamel color changes hue or makes a strong light/dark step.
function colorBoundary(colors: Uint8ClampedArray, a: number, b: number) {
  const red = colors[a] - colors[b];
  const green = colors[a + 1] - colors[b + 1];
  const blue = colors[a + 2] - colors[b + 2];
  const max = Math.max(red, green, blue),
    min = Math.min(red, green, blue);
  return Math.max(max, -min) >= 88 || max - min >= 40;
}

const strongEdge = -2;
const weakEdge = -1;

// Hysteresis: trace through weak samples only on continuous edges with
// evidence for two distinct fills. Do this before expanding lines to metal.
function traceDividers(field: Float32Array, width: number, count: number, unit: number) {
  const queue = new Int32Array(Math.min(count, field.length));
  const neighbors = [-1, 1, -width, width, -width - 1, -width + 1, width - 1, width + 1];
  let found = false;
  for (let i = 0; i < field.length; i++) {
    if (field[i] >= 0) continue;
    let n = 1,
      strong = field[i] === strongEdge ? 1 : 0;
    queue[0] = i;
    field[i] = 0;
    for (let k = 0; k < n; k++) {
      const j = queue[k];
      for (const offset of neighbors) {
        const q = j + offset;
        if (field[q] < 0) {
          if (field[q] === strongEdge) strong++;
          field[q] = 0;
          queue[n++] = q;
        }
      }
    }
    if (n < Math.max(5, unit) || strong < n * 0.25) {
      for (let k = 0; k < n; k++) field[queue[k]] = 1e8;
    } else found = true;
  }
  return found;
}

export function prepareLogo(pixels: ImageData, background: BadgeBackground) {
  const { width: w } = pixels;
  cutMatte(pixels, background);
  const rgba = pixels.data;
  const { left, right, top, bottom, opacity } = inkBounds(pixels);
  if (right < left) throw new Error('Empty image');
  const logoWidth = right - left + 1,
    logoHeight = bottom - top + 1;
  const unit = Math.sqrt(logoWidth * logoHeight) / 100;
  const margin = Math.ceil(unit * 19.2) + 5;
  const width = logoWidth + margin * 2,
    height = logoHeight + margin * 2;
  const outline = new Float32Array(width * height).fill(1e8);
  const colors = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < logoHeight; y++) {
    const src = ((top + y) * w + left) * 4;
    colors.set(rgba.subarray(src, src + logoWidth * 4), ((y + margin) * width + margin) * 4);
  }

  // The same coverage threshold drives both halves of the signed field.
  // Ignore faint exported shadows but allow translucent artwork.
  const cutoff = opacity * 0.5;
  let radiusSquared = 0;
  const inside = new Float32Array(width * height);
  for (let y = margin; y < height - margin; y++) {
    let leftmost = width,
      rightmost = -1;
    for (let x = margin; x < width - margin; x++) {
      const i = y * width + x;
      const p = i * 4;
      const a = colors[p + 3];
      if (!a) continue;
      if (a < 255 && (enclosed(colors, p + 3, 4) || enclosed(colors, p + 3, width * 4)))
        colors[p + 3] = 255;
      if (colors[p + 3] < cutoff) continue;
      outline[i] = 0;
      leftmost = Math.min(leftmost, x);
      rightmost = x;
      // Carry the subpixel coverage of the closest boundary into the
      // outer bevel. Quantizing the silhouette shifts narrow reflections.
      const low = Math.min(
        colors[p - 1],
        colors[p + 7],
        colors[p + 3 - 4 * width],
        colors[p + 3 + 4 * width],
      );
      if (low < cutoff) inside[i] = clamp(1 - (colors[p + 3] + low) / opacity, 0.5, -0.5);
    }
    if (rightmost >= 0) {
      const dx = Math.max(width / 2 - leftmost - 0.5, rightmost + 0.5 - width / 2);
      radiusSquared = Math.max(radiusSquared, dx * dx + (y + 0.5 - height / 2) ** 2);
    }
  }
  distance(outline, width, height, inside);
  for (let i = 0; i < outline.length; i++) {
    if (outline[i] === 0) inside[i] = 1e8;
    else {
      outline[i] += inside[i];
      inside[i] = 0;
    }
  }
  distance(inside, width, height);
  for (let i = 0; i < inside.length; i++) outline[i] -= inside[i];

  // Smooth the signed silhouette once, before deriving either metal edge.
  // Taking the absolute distance first preserves small notches on diagonals.
  smooth(outline, width, height, Math.max(1, Math.round(unit * 0.32)));
  smooth(outline, width, height, Math.max(1, Math.round(unit * 0.22)));

  const work = outline.slice();
  refineContour(outline, inside, work, width, height, unit);
  const logo = { width, height, unit, margin, colors, outline };
  const wires = findDividers(logo, cutoff, inside, work);
  return { ...logo, wires, radius: Math.sqrt(radiusSquared) + 0.5 };
}

function findDividers(
  { colors, outline, width, height, margin, unit }: Omit<PreparedLogo, 'wires' | 'radius'>,
  cutoff: number,
  offsets: Float32Array,
  work: Float32Array,
): Float32Array | undefined {
  // Reuse the two contour work buffers for the subpixel offsets and divider map.
  let wires: Float32Array | undefined;
  const reach = Math.max(2, Math.ceil(unit * 0.6));
  // Sample farther than the antialiasing footprint to distinguish two
  // flat, low-contrast fills from a brightness step inside a gradient.
  const probe = Math.min(margin, Math.max(8, Math.ceil(unit * 2.5)));
  let candidates = 0;
  for (let y = margin; y < height - margin; y++)
    for (let x = margin; x < width - margin; x++) {
      const i = y * width + x;
      const p = i * 4;
      if (colors[p + 3] < cutoff) continue;
      for (let axis = 0; axis < 2; axis++) {
        const d = axis ? width : 1;
        const q = p - d * 4;
        if (colors[q + 3] < cutoff) continue;
        const jump = contrast(colors, p, q);
        if (jump < 10) continue;
        const lo = colors[q - 4 * d + 3] >= cutoff ? q - 4 * d : q;
        const hi = colors[p + 4 * d + 3] >= cutoff ? p + 4 * d : p;
        const span = contrast(colors, lo, hi);
        if (span < 24) continue;
        // A smooth ramp has a similar slope on either side of a pixel.
        if (
          jump < 32 &&
          (contrast(colors, lo, lo - 4 * d) + contrast(colors, hi, hi + 4 * d)) * 2 > span
        )
          continue;
        // Thin a blended color transition to its strongest pixel pair.
        const start = contrast(colors, q, lo),
          end = contrast(colors, p, hi);
        if (start > jump || end >= jump) continue;
        // A divider needs material on both sides. Ignore matte fringes
        // and highlights running along the outer lip.
        const a = q - 4 * d * reach,
          b = p + 4 * d * reach;
        if (
          colors[a + 3] < cutoff ||
          colors[b + 3] < cutoff ||
          contrast(colors, a, b) < span * 0.55
        )
          continue;
        const startProbe = q - 4 * d * probe,
          endProbe = p + 4 * d * probe;
        const strong =
          colorBoundary(colors, lo, hi) ||
          (colors[startProbe + 3] >= cutoff &&
            colors[endProbe + 3] >= cutoff &&
            contrast(colors, a, lo) <= 2 &&
            contrast(colors, b, hi) <= 2 &&
            contrast(colors, startProbe, lo) <= 2 &&
            contrast(colors, endProbe, hi) <= 2);
        // Recover the fractional crossing from the blend on each side.
        // The same shift widens one cell and narrows its neighbor.
        const shift = clamp((end - start) / span, 0.5, -0.5);
        wires ??= work.fill(1e8);
        const flag = strong ? strongEdge : weakEdge;
        wires[i] = Math.min(wires[i], flag);
        wires[i - d] = Math.min(wires[i - d], flag);
        candidates += 2;
        offsets[i] = -shift;
        offsets[i - d] = shift;
      }
    }
  // A cell boundary can change from a color transition to a silhouette
  // at a tangent. Join both before filtering so the highlight stays continuous.
  if (!wires || !traceDividers(wires, width, candidates, unit)) return;
  distance(wires, width, height, offsets);
  for (let i = 0; i < wires.length; i++) {
    wires[i] = Math.max(0, Math.min(wires[i] + offsets[i], Math.abs(outline[i]) - 1));
  }
  smooth(wires, width, height, Math.max(1, Math.round(unit * 0.24)));
  smooth(wires, width, height, Math.max(1, Math.round(unit * 0.14)));
  return wires;
}

export const dividerRadius = (unit: number) => Math.max(1.2, unit * 0.26);

export const metals = {
  silver: [1, 0.958, 0.896],
  gold: [1, 0.734, 0.319],
  copper: [1, 0.635, 0.49],
  gunmetal: [0.47, 0.49, 0.54],
};

// Pick a solid mounting point once per texture. Prefer the center, then the
// upper part of the design when a cutout or a thin stroke crosses the center.
export function pinMount({ outline, width, height, margin, unit }: PreparedLogo) {
  const target = unit * 15;
  const step = Math.max(1, Math.floor(unit * 0.5));
  let best = -Infinity;
  let mount = { x: 0, y: 0, clearance: 0 };
  for (let j = margin; j < height - margin; j += step) {
    for (let i = margin; i < width - margin; i += step) {
      const clearance = -outline[j * width + i];
      if (clearance <= 0) continue;
      const x = i + 0.5 - width / 2;
      const y = j + 0.5 - height / 2;
      const score = Math.min(clearance, target) - ((0.004 * (x * x + y * y)) / unit + 0.018 * y);
      if (score > best) {
        best = score;
        mount = { x, y, clearance };
      }
    }
  }
  return mount;
}

export function pinRadius(mount: ReturnType<typeof pinMount>, unit: number, border: number) {
  return Math.min(14 * unit, (mount.clearance + border) * 0.82);
}

export function bakeBadge(logo: ReturnType<typeof prepareLogo>, material: BadgeMaterial) {
  const { width: w, height: h, unit, margin, colors, outline, wires } = logo;
  const metal = metals[material.finish];
  const pad = clamp(material.padding, 14) * unit;
  const rim = Math.max(1.6, clamp(material.rim, 4, 0.4) * unit);
  const gloss = clamp(material.gloss);
  const crop = Math.max(0, margin - Math.ceil(pad + rim) - 3);
  const width = w - 2 * crop,
    height = h - 2 * crop;
  const face = surface(width, height),
    edge = surface(width, height);
  face.fillStyle = material.backing;
  face.fillRect(0, 0, 1, 1);
  const base = face.getImageData(0, 0, 1, 1).data;
  const front = face.createImageData(width, height),
    side = edge.createImageData(width, height);
  const radius = Math.max(1, Math.round(unit * 1.1));
  const reach = radius * w;
  const dividers = material.seams ? wires : undefined;
  const wireSize = dividers ? dividerRadius(unit) : 0;
  function lipDistance(index: number) {
    if (!dividers) return pad - outline[index];
    return pad === 0 ? dividers[index] : Math.min(pad - outline[index], dividers[index]);
  }
  const lip = Math.max(1, unit * 1.2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y + crop) * w + x + crop;
      const p = (y * width + x) * 4;
      const d = outline[i] - pad;
      const alpha = clamp(rim - d + 0.5);
      if (!alpha) continue;
      const wire = dividers ? dividers[i] : Infinity;
      const dist = Math.min(-d, wire - wireSize);
      const reflect = clamp(0.5 - dist);
      const band = clamp(d + 0.5);
      const dx =
        d > 0
          ? (outline[i + radius] - outline[i - radius]) / (2 * radius)
          : (lipDistance(i - radius) - lipDistance(i + radius)) / (2 * radius);
      const dy =
        d > 0
          ? (outline[i + reach] - outline[i - reach]) / (2 * radius)
          : (lipDistance(i - reach) - lipDistance(i + reach)) / (2 * radius);
      const light = clamp(-0.56 * dx - 0.83 * dy, 1, -1);
      const u = x / width,
        v = y / height;
      const strip = u * 0.85 + v * 0.54;
      const noise = ((Math.imul(i, 0x9e3779b1) >>> 24) / 255 - 0.5) * 3;
      const shine = gloss * (9 * (1 - v) + 23 * clamp(1 - Math.abs(strip - 0.36) * 7) ** 2);
      const t = clamp(d / rim);
      // Reflected dark room, two softboxes and a fine bright machined edge.
      const env = 0.5 + 0.5 * Math.sin(5 * dx + 3 * dy + strip * 7);
      const roll = clamp(1 - Math.abs(t - 0.48) * 2);
      const brightness =
        band > 0
          ? 48 + roll * 157 + light * 36 + env * 58 + 85 * clamp(1 - Math.abs(t - 0.78) * 9)
          : 126 + light * 57 + env * 82;
      const bevel = clamp(1 - Math.abs(dist - lip * 0.68) / (lip * 0.55));
      const spec = gloss * bevel ** 2 * (18 + 148 * clamp(light) ** 3);
      const shade = 1 - 0.48 * clamp(1 - dist / lip) ** 2 + light * 0.09 * bevel - 0.045 * v;
      // The reverse is a continuous sheet. Only its perimeter follows
      // the silhouette normal. Front color dividers must not emboss it.
      const reverse =
        d > 0
          ? 60 + env * 79 + light * 30
          : 188 + 34 * Math.sin(strip * 4.6) + 36 * clamp(1 - Math.abs(strip - 0.42) * 4) + noise;
      const mix = colors[i * 4 + 3] / 255;
      for (let c = 0; c < 3; c++) {
        const pigment = base[c] * (1 - mix) + colors[i * 4 + c] * mix;
        const enamel = pigment * shade + spec + shine + noise;
        const polished = brightness * metal[c] + Math.max(0, brightness - 223) * 0.72;
        front.data[p + c] = enamel * (1 - reflect) + polished * reflect;
        side.data[p + c] = reverse * metal[c];
      }
      front.data[p + 3] = side.data[p + 3] = alpha * 255;
    }
  face.putImageData(front, 0, 0);
  edge.putImageData(side, 0, 0);
  return {
    face: face.canvas,
    edge: edge.canvas,
    unit,
    mount: pinMount(logo),
    diameter: 2 * (logo.radius + pad + rim),
  };
}

export type BadgeSurfaces = {
  mount: ReturnType<typeof pinMount>;
  diameter: number;
  face: HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
  edge: HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
  unit: number;
};
export type PreparedLogo = ReturnType<typeof prepareLogo>;
export type BadgeJob = { id: number; pixels: ImageData; background: BadgeBackground };
