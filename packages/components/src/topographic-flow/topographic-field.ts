/** Seeded gradient noise and marching squares; no external runtime or assets. */
export type ContourPoint = { x: number; y: number };
export type Contour = { points: ContourPoint[]; closed: boolean; level: number };
export type ContourSpline = {
  start: ContourPoint;
  segments: { control1: ContourPoint; control2: ContourPoint; end: ContourPoint }[];
};

/** Uniform cubic B-splines keep both tangent and curvature continuous at every join. */
export function createContourSpline(points: ContourPoint[], closed: boolean): ContourSpline {
  const at = (index: number) =>
    points[
      closed
        ? (index + points.length) % points.length
        : Math.max(0, Math.min(points.length - 1, index))
    ];
  const knot = (a: ContourPoint, b: ContourPoint, c: ContourPoint) => ({
    x: (a.x + 4 * b.x + c.x) / 6,
    y: (a.y + 4 * b.y + c.y) / 6,
  });
  const startIndex = closed ? 0 : -1;
  const start = knot(at(startIndex - 1), at(startIndex), at(startIndex + 1));
  const segments: ContourSpline['segments'] = [];
  for (let i = startIndex; i < points.length; i++) {
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2);
    segments.push({
      control1: { x: (2 * a.x + b.x) / 3, y: (2 * a.y + b.y) / 3 },
      control2: { x: (a.x + 2 * b.x) / 3, y: (a.y + 2 * b.y) / 3 },
      end: knot(a, b, c),
    });
  }
  return { start, segments };
}

export type ContourMotionSpline = {
  rest: ContourSpline;
  cosine: ContourSpline;
  sine: ContourSpline;
};

/** Convert a change in elevation into travel along the contour normal.
 * The local curvature limits travel near summits and narrow turns, while broad
 * slopes breathe more freely. There is no translation or rotation field.
 */
export function createContourMotionSpline(
  curve: Contour,
  scale: number,
  distortion: number,
  seed: number,
  sampleHeight = createElevationField(seed),
): ContourMotionSpline {
  const offset = ((((Math.round(seed) * 0.61803398875) % 1) + 1) % 1) * Math.PI * 2;
  const at = (index: number) =>
    curve.points[
      curve.closed
        ? (index + curve.points.length) % curve.points.length
        : Math.max(0, Math.min(curve.points.length - 1, index))
    ];
  const normals = curve.points.map((_, index) => {
    const before = at(index - 1),
      after = at(index + 1);
    const length = Math.hypot(after.x - before.x, after.y - before.y);
    return {
      x: length > 1e-8 ? -(after.y - before.y) / length : 0,
      y: length > 1e-8 ? (after.x - before.x) / length : 0,
    };
  });
  let basis = curve.points.map((point, index) => {
    const before = at(index - 1),
      after = at(index + 1);
    const tx = after.x - before.x,
      ty = after.y - before.y;
    const length = Math.hypot(tx, ty);
    if (length < 1e-8) return { cosine: { x: 0, y: 0 }, sine: { x: 0, y: 0 } };
    const nx = -ty / length,
      ny = tx / length;
    const ax = point.x - before.x,
      ay = point.y - before.y;
    const bx = after.x - point.x,
      by = after.y - point.y;
    const turn = Math.abs(ax * by - ay * bx);
    const radius =
      turn < 1e-8 ? Infinity : (Math.hypot(ax, ay) * Math.hypot(bx, by) * length) / (2 * turn);
    const x = point.x / scale,
      y = point.y / scale,
      epsilon = 2 / scale;
    const slope =
      (sampleHeight(x + nx * epsilon, y + ny * epsilon, 0, distortion) -
        sampleHeight(x - nx * epsilon, y - ny * epsilon, 0, distortion)) /
      (2 * epsilon);
    // Vertical height modes are coherent across neighboring elevations.
    // A regularized inverse slope prevents singular travel at a flat summit.
    const gain = (-scale * slope) / (slope * slope + 0.25);
    const heightSine =
      (0.11 + 0.02 * distortion) * (0.7 + 0.3 * Math.cos(0.6 * x - 0.4 * y + offset));
    const heightCosine = 0.035 * Math.sin(0.3 * x + 0.55 * y + offset + 0.7);
    const maximumTravel = Math.abs(gain) * (Math.abs(heightSine) + 2 * Math.abs(heightCosine));
    let limit = Math.min(scale * 0.14, radius * 0.22);
    // Opposing branches also bound travel: a long narrow summit may have
    // almost straight sides even though there is very little room between them.
    for (let other = 0; other < curve.points.length; other++) {
      let separation = Math.abs(index - other);
      if (curve.closed) separation = Math.min(separation, curve.points.length - separation);
      if (separation < 5 || nx * normals[other].x + ny * normals[other].y > -0.7) continue;
      const dx = point.x - curve.points[other].x,
        dy = point.y - curve.points[other].y;
      // A hypotenuse is never shorter than a leg, so distant points cannot win.
      if (0.18 * Math.max(Math.abs(dx), Math.abs(dy)) >= limit) continue;
      limit = Math.min(limit, 0.18 * Math.hypot(dx, dy));
    }
    const weight = maximumTravel > 0 ? Math.min(1, limit / maximumTravel) : 0;
    const sine = gain * heightSine * weight,
      cosine = gain * heightCosine * weight;
    return { cosine: { x: nx * cosine, y: ny * cosine }, sine: { x: nx * sine, y: ny * sine } };
  });
  // Smooth the height response along material distance, before fitting. This
  // removes small slope/curvature variations from the morph without resampling
  // the line or changing the locations of its material cuts.
  const passes = Math.max(4, Math.min(18, Math.round(2 * ((scale * 0.035) / 8) ** 2)));
  for (let pass = 0; pass < passes; pass++) {
    basis = basis.map((point, index) => {
      if (!curve.closed && (index === 0 || index === basis.length - 1)) return point;
      const before = basis[(index + basis.length - 1) % basis.length],
        after = basis[(index + 1) % basis.length];
      return {
        cosine: {
          x: (before.cosine.x + 2 * point.cosine.x + after.cosine.x) / 4,
          y: (before.cosine.y + 2 * point.cosine.y + after.cosine.y) / 4,
        },
        sine: {
          x: (before.sine.x + 2 * point.sine.x + after.sine.x) / 4,
          y: (before.sine.y + 2 * point.sine.y + after.sine.y) / 4,
        },
      };
    });
  }
  return {
    rest: createContourSpline(curve.points, curve.closed),
    cosine: createContourSpline(
      basis.map((point) => point.cosine),
      curve.closed,
    ),
    sine: createContourSpline(
      basis.map((point) => point.sine),
      curve.closed,
    ),
  };
}

// Bernstein weights of the sixteen steps that measure each cubic's length.
const lengthWeights = Array.from({ length: 16 }, (_, index) => {
  const t = (index + 1) / 16,
    u = 1 - t;
  return [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
});

/** Each cubic stores four [rest x/y, cosine x/y, sine x/y] points plus a move flag. */
export function compileContourPath(
  basis: ContourMotionSpline,
  dashLength?: number,
  dashGap = 0,
): Float64Array {
  const commands: number[] = [];
  let distance = 0,
    connected = false;
  const period = (dashLength ?? 0) + dashGap;
  const point = (rest: ContourPoint, cosine: ContourPoint, sine: ContourPoint) => [
    rest.x,
    rest.y,
    cosine.x,
    cosine.y,
    sine.x,
    sine.y,
  ];
  const split = (cubic: number[][], t: number): [number[][], number[][]] => {
    const mix = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * t);
    const a = mix(cubic[0], cubic[1]),
      b = mix(cubic[1], cubic[2]),
      c = mix(cubic[2], cubic[3]);
    const d = mix(a, b),
      e = mix(b, c),
      f = mix(d, e);
    return [
      [cubic[0], a, d, f],
      [f, e, c, cubic[3]],
    ];
  };
  for (let index = 0; index < basis.rest.segments.length; index++) {
    const cubic = [
      point(
        index ? basis.rest.segments[index - 1].end : basis.rest.start,
        index ? basis.cosine.segments[index - 1].end : basis.cosine.start,
        index ? basis.sine.segments[index - 1].end : basis.sine.start,
      ),
      ...(['control1', 'control2', 'end'] as const).map((key) =>
        point(
          basis.rest.segments[index][key],
          basis.cosine.segments[index][key],
          basis.sine.segments[index][key],
        ),
      ),
    ];
    if (dashLength === undefined) {
      commands.push(...cubic.flat(), index === 0 ? 1 : 0);
      continue;
    }
    // Measure in the rest pose only. These material cut points never slide
    // around a changing contour as Canvas's native dash pattern would.
    const lengths = [0];
    let length = 0,
      [previousX, previousY] = cubic[0];
    for (const [w0, w1, w2, w3] of lengthWeights) {
      const x = w0 * cubic[0][0] + w1 * cubic[1][0] + w2 * cubic[2][0] + w3 * cubic[3][0],
        y = w0 * cubic[0][1] + w1 * cubic[1][1] + w2 * cubic[2][1] + w3 * cubic[3][1];
      length += Math.hypot(x - previousX, y - previousY);
      lengths.push(length);
      previousX = x;
      previousY = y;
    }
    const parameterAt = (offset: number) => {
      if (offset >= length) return 1;
      let sample = 1;
      while (lengths[sample] < offset) sample++;
      return (
        (sample -
          1 +
          (offset - lengths[sample - 1]) / Math.max(1e-12, lengths[sample] - lengths[sample - 1])) /
        16
      );
    };
    let offset = 0,
      from = 0;
    while (offset < length - 1e-9) {
      const phase = (distance + offset + 1e-9) % period;
      const visible = phase < dashLength;
      const remaining = (visible ? dashLength : period) - phase;
      const end = Math.min(length, offset + remaining);
      const to = parameterAt(end);
      if (visible) {
        const left = to === 1 ? cubic : split(cubic, to)[0];
        const piece = from === 0 ? left : split(left, from / to)[1];
        commands.push(...piece.flat(), connected ? 0 : 1);
      }
      connected = visible;
      offset = end;
      from = to;
    }
    distance += length;
  }
  return new Float64Array(commands);
}

/** Smooth by physical distance, so clustered grid crossings cannot form pinched tips. */
export function roundContour(
  points: ContourPoint[],
  closed: boolean,
  spacing: number,
  radius = spacing,
) {
  const lengths = [0];
  const count = points.length + (closed ? 1 : 0);
  for (let i = 1; i < count; i++) {
    const a = points[i - 1],
      b = points[i % points.length];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = lengths.at(-1)!;
  if (length < 0.01) return points;
  const segments = Math.max(closed ? 8 : 2, Math.ceil(length / spacing));
  const samples: ContourPoint[] = [];
  let edge = 1;
  for (let i = 0; i < segments + (closed ? 0 : 1); i++) {
    const distance = (i / segments) * length;
    while (edge < lengths.length - 1 && lengths[edge] < distance) edge++;
    const a = points[edge - 1],
      b = points[edge % points.length];
    const t = (distance - lengths[edge - 1]) / Math.max(1e-10, lengths[edge] - lengths[edge - 1]);
    samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  let rounded = samples;
  // Preserve the rounding radius when using a denser support grid.
  const passes = Math.max(2, Math.min(128, Math.round(2 * (radius / spacing) ** 2)));
  for (let pass = 0; pass < passes; pass++) {
    rounded = rounded.map((point, i, all) => {
      if (!closed && (i === 0 || i === all.length - 1)) return point;
      const before = all[(i + all.length - 1) % all.length],
        after = all[(i + 1) % all.length];
      return {
        x: (before.x + 2 * point.x + after.x) / 4,
        y: (before.y + 2 * point.y + after.y) / 4,
      };
    });
  }
  return rounded;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createElevationField(seed: number) {
  const permutation = new Uint8Array(512);
  const values = Array.from({ length: 256 }, (_, i) => i);
  let state = (Math.round(seed) ^ 0x9e3779b9) >>> 0;
  const random = () => {
    state += 0x6d2b79f5;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  for (let i = 0; i < 512; i++) permutation[i] = values[i & 255];
  const gradientX = new Float64Array(256),
    gradientY = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const angle = random() * Math.PI * 2;
    gradientX[i] = Math.cos(angle);
    gradientY[i] = Math.sin(angle);
  }
  // A rotation turns every lattice gradient by the same angle, so turn the 256
  // unit vectors once per time value instead of four times per noise lookup.
  // Each table is laid out as (x, y) pairs in permutation order.
  const createRotation = () => ({ broad: new Float64Array(1024), detail: new Float64Array(1024) });
  const turn = (gradients: Float64Array, angle: number) => {
    const cosine = Math.cos(angle),
      sine = Math.sin(angle);
    for (let i = 0; i < 512; i++) {
      const gx = gradientX[permutation[i]],
        gy = gradientY[permutation[i]];
      gradients[i * 2] = gx * cosine - gy * sine;
      gradients[i * 2 + 1] = gx * sine + gy * cosine;
    }
  };
  const rotate = (rotation: ReturnType<typeof createRotation>, phase: number) => {
    turn(rotation.broad, 0.3 * Math.sin(phase));
    turn(rotation.detail, 0.3 * Math.cos(phase));
  };
  const noise = (x: number, y: number, gradients: Float64Array) => {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const fx = x - ix,
      fy = y - iy,
      across = fade(fx);
    const a = (permutation[ix & 255] + (iy & 255)) * 2;
    const b = (permutation[(ix + 1) & 255] + (iy & 255)) * 2;
    return lerp(
      lerp(
        gradients[a] * fx + gradients[a + 1] * fy,
        gradients[b] * (fx - 1) + gradients[b + 1] * fy,
        across,
      ),
      lerp(
        gradients[a + 2] * fx + gradients[a + 3] * (fy - 1),
        gradients[b + 2] * (fx - 1) + gradients[b + 3] * (fy - 1),
        across,
      ),
      fade(fy),
    );
  };
  const mainRotation = createRotation(),
    layerRotation = createRotation(),
    crossRotation = createRotation();
  let previousTime = NaN,
    phase = 0;
  let orbitX = 0,
    orbitY = 0,
    secondX = 0,
    secondY = 0,
    pigmentX = 0,
    pigmentY = 0;
  const morph = (x: number, y: number, { broad, detail }: typeof mainRotation) =>
    0.96 * noise(x, y, broad) +
    0.12 * noise(0.8 * x - 0.6 * y + 29, 0.6 * x + 0.8 * y - 17, detail);
  return (x: number, y: number, time: number, distortion: number) => {
    if (time !== previousTime) {
      previousTime = time;
      // Grain Gradient's Drift cadence: a slow closed cycle with continuous velocity.
      phase = ((time + 18) * 0.02) % (Math.PI * 2);
      rotate(mainRotation, phase);
      rotate(layerRotation, phase + 0.7);
      rotate(crossRotation, phase - 1.3);
      orbitX = Math.cos(phase);
      orbitY = Math.sin(phase);
      secondX = Math.cos(2 * phase);
      secondY = Math.sin(2 * phase);
      pigmentX = 0.32 * (secondX - 1);
      pigmentY = 0.32 * secondY;
    }
    // Two broad, evolving domains carry the hills together. Small detail shares
    // the same phase, rather than animating each contour independently.
    const frequency = 1.25;
    const reach = 0.23 * distortion;
    let bendX = 0,
      bendY = 0;
    for (let layer = 0; layer < 2; layer++) {
      const px = x * frequency + bendX + 17 * layer;
      const py = y * frequency + bendY - 9 * layer;
      const ox = layer ? secondX : orbitX,
        oy = layer ? secondY : orbitY;
      bendX = reach * morph(px + 0.55 * ox, py + 0.55 * oy, layer ? layerRotation : mainRotation);
      bendY =
        reach *
        morph(
          0.6 * px - 0.8 * py - 13 - 0.42 * ox,
          0.8 * px + 0.6 * py + 8 - 0.42 * oy,
          crossRotation,
        );
    }
    return (
      1.6 * morph(x * frequency + bendX + pigmentX, y * frequency + bendY + pigmentY, mainRotation)
    );
  };
}

/** Stitch shared grid edges so dashes follow entire curves, never individual cells. */
export function traceContours(
  field: Float32Array,
  columns: number,
  rows: number,
  width: number,
  height: number,
  density: number,
): Contour[] {
  const contours: Contour[] = [];
  const stepX = width / (columns - 1),
    stepY = height / (rows - 1);
  const horizontalCount = (columns - 1) * rows;
  const spacing = 1 / density,
    range = Math.ceil(density);
  const levels = Array.from(
    { length: 2 * range + 1 },
    (_, index) => (index - range) * spacing + 0.037,
  );
  // Sort cells by the levels that cross them, in one scan of the grid. Most
  // cells cross no contour, especially on broad, smooth terrain.
  const crossings: number[][] = levels.map(() => []);
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < columns - 1; x++) {
      const i = y * columns + x;
      const a = field[i],
        b = field[i + 1],
        c = field[i + columns + 1],
        d = field[i + columns];
      const low = Math.min(a, b, c, d),
        high = Math.max(a, b, c, d);
      let index = Math.max(0, Math.floor((low - 0.037) * density) + range);
      while (levels[index] <= low) index++;
      for (; levels[index] <= high; index++) crossings[index].push(i);
    }
  }
  // Nodes are the crossed grid edges, numbered in discovery order across all
  // levels. An edge touches two cells, so a node has at most two neighbors.
  const nodeAt = new Int32Array(horizontalCount + columns * (rows - 1)).fill(-1);
  const nodes: ContourPoint[] = [],
    before: number[] = [],
    after: number[] = [],
    visited: boolean[] = [];
  const connect = (a: number, b: number) => {
    if (before[a] < 0) before[a] = b;
    else after[a] = b;
    if (before[b] < 0) before[b] = a;
    else after[b] = a;
  };
  const crossed = [0, 0, 0, 0];
  for (let levelIndex = -range; levelIndex <= range; levelIndex++) {
    const level = levels[levelIndex + range],
      firstNode = nodes.length;
    let count = 0;
    // Follow one cell edge from (x, y) towards (x + dx, y + dy).
    const cross = (
      edge: number,
      from: number,
      to: number,
      x: number,
      y: number,
      dx: number,
      dy: number,
    ) => {
      if (from >= level === to >= level) return;
      // Entries left by an earlier level point below this level's first node.
      if (nodeAt[edge] < firstNode) {
        const t = (level - from) / (to - from);
        nodeAt[edge] = nodes.length;
        nodes.push({ x: (x + dx * t) * stepX, y: (y + dy * t) * stepY });
        before.push(-1);
        after.push(-1);
        visited.push(false);
      }
      crossed[count++] = nodeAt[edge];
    };
    for (const i of crossings[levelIndex + range]) {
      const y = Math.floor(i / columns),
        x = i - y * columns;
      const a = field[i],
        b = field[i + 1],
        c = field[i + columns + 1],
        d = field[i + columns];
      count = 0;
      cross(i - y, a, b, x, y, 1, 0);
      cross(horizontalCount + i + 1, b, c, x + 1, y, 0, 1);
      cross(i - y + columns - 1, c, d, x + 1, y + 1, -1, 0);
      cross(horizontalCount + i, d, a, x, y + 1, 0, -1);
      if (count === 2) connect(crossed[0], crossed[1]);
      else if (count === 4) {
        // Asymptotic decider resolves saddle cells without crossing contours.
        const q = (a - level) * (c - level) - (b - level) * (d - level);
        if (q >= 0) {
          connect(crossed[0], crossed[1]);
          connect(crossed[2], crossed[3]);
        } else {
          connect(crossed[0], crossed[3]);
          connect(crossed[1], crossed[2]);
        }
      }
    }
    const walk = (start: number) => {
      const points: ContourPoint[] = [];
      let node = start,
        closed = false;
      while (node >= 0 && !visited[node]) {
        visited[node] = true;
        points.push(nodes[node]);
        const previous = before[node],
          next = after[node];
        if (points.length > 2 && (previous === start || next === start)) {
          closed = true;
          break;
        }
        node = previous >= 0 && !visited[previous] ? previous : next;
      }
      if (points.length > 2) {
        if (closed) {
          let area = 0;
          for (let i = 0; i < points.length; i++) {
            const a = points[i],
              b = points[(i + 1) % points.length];
            area += a.x * b.y - b.x * a.y;
          }
          if (area < 0) points.reverse();
        }
        contours.push({ points, closed, level: levelIndex });
      }
    };
    // Start open curves at the viewport boundary before consuming closed loops.
    for (let node = firstNode; node < nodes.length; node++)
      if (after[node] < 0 && !visited[node]) walk(node);
    for (let node = firstNode; node < nodes.length; node++) if (!visited[node]) walk(node);
  }
  return contours;
}
