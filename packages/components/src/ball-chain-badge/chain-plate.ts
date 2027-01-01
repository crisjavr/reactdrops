import type { PreparedLogo } from '../enamel-badge/enamel-material';

// The badge as a solid: the die-cut silhouette, a ring for the chain that grows
// out of its top edge, and short bars that tie loose parts of a logo together.
// Lengths are in badge units (1% of the logo's mean size), y points down and
// the origin is the center of the artwork. The shader evaluates the same shape.

export interface Plate {
  /** Center of the hole, its radius and the outer radius of the ring. */
  tab: { x: number; y: number; hole: number; radius: number };
  /** x1, y1, x2, y2 per bar. */
  bridges: number[];
  bridgeRadius: number;
  /** Center of mass and the squared radii of gyration of the flat shape. */
  mass: { x: number; y: number; xx: number; yy: number };
  /** left, top, right, bottom of the metal. */
  bounds: [number, number, number, number];
  /** Signed distance to the metal. Negative inside, positive in the hole. */
  distance: (x: number, y: number) => number;
}

export const maxBridges = 12;
// How softly the ring and the bars flow into the rim.
export const tabFillet = 4.5;
export const bridgeFillet = 2.5;

export function smoothMin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function capsule(x: number, y: number, b: number[], i: number) {
  const dx = b[i + 2] - b[i],
    dy = b[i + 3] - b[i + 1];
  const px = x - b[i],
    py = y - b[i + 1];
  const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - dx * t, py - dy * t);
}

const resolution = 176;

export function buildPlate(
  { outline, width, height, unit }: Pick<PreparedLogo, 'outline' | 'width' | 'height' | 'unit'>,
  border: number,
  beadRadius: number,
  holeOffset = 0,
): Plate {
  const w = width / unit,
    h = height / unit;
  const cell = Math.max(w, h) / resolution;
  const cols = Math.ceil(w / cell),
    rows = Math.ceil(h / cell);
  const field = new Float32Array(cols * rows);
  const atX = (i: number) => (i + 0.5) * cell - w / 2;
  const atY = (j: number) => (j + 0.5) * cell - h / 2;
  for (let j = 0; j < rows; j++) {
    const row = Math.min(height - 1, Math.floor((j + 0.5) * cell * unit)) * width;
    for (let i = 0; i < cols; i++)
      field[j * cols + i] =
        outline[row + Math.min(width - 1, Math.floor((i + 0.5) * cell * unit))] / unit - border;
  }
  function silhouette(x: number, y: number) {
    const u = (x + w / 2) / cell - 0.5,
      v = (y + h / 2) / cell - 0.5;
    const cu = Math.min(cols - 1.001, Math.max(0, u)),
      cv = Math.min(rows - 1.001, Math.max(0, v));
    const i = Math.floor(cu),
      j = Math.floor(cv);
    const fx = cu - i,
      fy = cv - j,
      k = j * cols + i;
    const top = field[k] + (field[k + 1] - field[k]) * fx;
    const bottom = field[k + cols] + (field[k + cols + 1] - field[k + cols]) * fx;
    return top + (bottom - top) * fy + Math.hypot(u - cu, v - cv) * cell;
  }

  // Balance point of the silhouette alone, to place the ring above it.
  let area = 0,
    balance = 0,
    top = Infinity;
  for (let k = 0; k < field.length; k++) {
    if (field[k] >= 0) continue;
    area++;
    balance += atX(k % cols);
    top = Math.min(top, atY(Math.floor(k / cols)));
  }
  balance /= area || 1;

  // Roll the ring over the upper contour. It always rests outside the rim, so
  // the hole can never bite into the artwork. Prefer the balance point, where
  // the badge hangs straight, unless a much higher spot is close by.
  const hole = beadRadius * 1.45;
  const wall = Math.max(2.7, beadRadius * 0.86);
  const seat = hole + wall * 0.5;
  const tab = { x: balance, y: top - seat, hole, radius: hole + wall };
  let best = Infinity;
  for (let dx = -45; dx <= 45; dx += 0.5) {
    const x = balance + holeOffset + dx;
    let y = top - seat - 1;
    const limit = h / 2;
    while (y < limit) {
      const gap = silhouette(x, y) - seat;
      if (gap < 0.04) break;
      y += Math.max(0.04, gap);
    }
    if (y >= limit) continue;
    const cost = Math.abs(dx) + 0.35 * (y - top);
    if (cost >= best) continue;
    best = cost;
    tab.x = x;
    tab.y = y;
  }

  const bridges: number[] = [];
  const bridgeRadius = Math.max(1.5, Math.min(2.4, border * 0.8));
  function distance(x: number, y: number) {
    let d = silhouette(x, y);
    for (let i = 0; i < bridges.length; i += 4)
      d = smoothMin(d, capsule(x, y, bridges, i) - bridgeRadius, bridgeFillet);
    const r = Math.hypot(x - tab.x, y - tab.y);
    return Math.max(smoothMin(d, r - tab.radius, tabFillet), tab.hole - r);
  }

  connect();

  let xx = 0,
    yy = 0,
    sum = 0,
    mx = 0,
    my = 0;
  const bounds: Plate['bounds'] = [Infinity, Infinity, -Infinity, -Infinity];
  // The ring can stick out of the sampled area. Integrate a wider frame.
  const extra = Math.ceil((2 * tab.radius) / cell);
  for (let j = -extra; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = atX(i),
        y = atY(j);
      if (distance(x, y) >= 0) continue;
      sum++;
      mx += x;
      my += y;
      xx += x * x;
      yy += y * y;
      bounds[0] = Math.min(bounds[0], x - cell);
      bounds[1] = Math.min(bounds[1], y - cell);
      bounds[2] = Math.max(bounds[2], x + cell);
      bounds[3] = Math.max(bounds[3], y + cell);
    }
  mx /= sum;
  my /= sum;
  const mass = { x: mx, y: my, xx: xx / sum - mx * mx, yy: yy / sum - my * my };
  return { tab, bridges, bridgeRadius, mass, bounds, distance };

  // A logo can have parts that do not touch (the leaf of an apple, the tiles of
  // a window). Hanging from one ring they need to be a single piece of metal:
  // grow a tree from the ring, always adding the shortest bar.
  function connect() {
    const label = new Int32Array(field.length).fill(-1);
    const parts: { cells: number[]; edge: number[]; joined: boolean }[] = [];
    const solid = (k: number) =>
      field[k] < 0 ||
      Math.hypot(atX(k % cols) - tab.x, atY(Math.floor(k / cols)) - tab.y) < tab.radius;
    for (let start = 0; start < field.length; start++) {
      if (label[start] >= 0 || !solid(start)) continue;
      const cells = [start],
        edge: number[] = [];
      label[start] = parts.length;
      for (let n = 0; n < cells.length; n++) {
        const k = cells[n];
        const x = k % cols;
        let boundary = false;
        for (const [next, inside] of [
          [k - 1, x > 0],
          [k + 1, x < cols - 1],
          [k - cols, k >= cols],
          [k + cols, k + cols < field.length],
        ] as const) {
          if (!inside || !solid(next)) {
            boundary = true;
            continue;
          }
          if (label[next] >= 0) continue;
          label[next] = parts.length;
          cells.push(next);
        }
        if (boundary) edge.push(k);
      }
      parts.push({ cells, edge, joined: false });
    }
    if (parts.length < 2) return;
    // The ring overlaps the rim, so the part next to it carries the weight.
    let root = parts[0],
      nearest = Infinity;
    for (const part of parts)
      for (const k of part.edge) {
        const d = Math.hypot(atX(k % cols) - tab.x, atY(Math.floor(k / cols)) - tab.y);
        if (d < nearest) {
          nearest = d;
          root = part;
        }
      }
    root.joined = true;
    const loose = parts
      .filter((part) => part !== root && part.cells.length > 3)
      .sort((a, b) => b.cells.length - a.cells.length)
      .slice(0, maxBridges);
    while (loose.some((part) => !part.joined)) {
      let link: { gap: number; part: (typeof parts)[number]; pairs: number[][] } | undefined;
      for (const part of loose) {
        if (part.joined) continue;
        let gap = Infinity;
        let pairs: number[][] = [];
        for (const other of parts) {
          if (!other.joined) continue;
          for (const a of part.edge) {
            const ax = a % cols,
              ay = Math.floor(a / cols);
            for (const b of other.edge) {
              const d = Math.hypot(ax - (b % cols), ay - Math.floor(b / cols));
              if (d > gap + 0.45) continue;
              if (d < gap - 0.45) pairs = [];
              gap = Math.min(gap, d);
              pairs.push([a, b]);
            }
          }
        }
        if (!link || gap < link.gap) link = { gap, part, pairs };
      }
      if (!link) return;
      // Parallel edges have many equally short bars. Take the one in the middle.
      const mid = (k: number[]) => [
        (atX(k[0] % cols) + atX(k[1] % cols)) / 2,
        (atY(Math.floor(k[0] / cols)) + atY(Math.floor(k[1] / cols))) / 2,
      ];
      const { pairs } = link;
      const mean = pairs
        .map(mid)
        .reduce((s, [x, y]) => [s[0] + x / pairs.length, s[1] + y / pairs.length], [0, 0]);
      const [a, b] = pairs.reduce((p, q) => {
        const [px, py] = mid(p),
          [qx, qy] = mid(q);
        return Math.hypot(qx - mean[0], qy - mean[1]) < Math.hypot(px - mean[0], py - mean[1])
          ? q
          : p;
      });
      bridges.push(
        atX(a % cols),
        atY(Math.floor(a / cols)),
        atX(b % cols),
        atY(Math.floor(b / cols)),
      );
      link.part.joined = true;
    }
  }
}
