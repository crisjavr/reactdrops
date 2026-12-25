export const depthOrigins = {
  'top-left': [0, 0],
  'top-center': [0.5, 0],
  'top-right': [1, 0],
  'center-left': [0, 0.5],
  center: [0.5, 0.5],
  'center-right': [1, 0.5],
  'bottom-left': [0, 1],
  'bottom-center': [0.5, 1],
  'bottom-right': [1, 1],
} as const;
export type DepthFieldOrigin = keyof typeof depthOrigins;
export type DepthFieldRotationDirection = 'counterclockwise' | 'clockwise';
export const depthPerspective = 1000;
export const depthPlaneUnit = 24;
const depthLensScale = 1.26;
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export type DepthTrack = { x: number; y: number; size: number; delay: number };
const trackCache = new Map<string, DepthTrack[]>();

function variation(index: number) {
  let value = Math.imul(index + 11, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

/** Balance screen coverage at every count without arranging images into rings. */
export function createTracks(count: number, spread: number, depth: number): DepthTrack[] {
  const key = `${count}:${spread}:${depth}`;
  let tracks = trackCache.get(key);
  if (tracks) trackCache.delete(key);
  else tracks = buildTracks(count, spread, depth);
  // Replay, source changes and repeated mounts share construction work. Keep
  // only four scenes, and return independent records so callers cannot mutate
  // cached geometry or its source ordering.
  trackCache.set(key, tracks);
  if (trackCache.size > 4) trackCache.delete(trackCache.keys().next().value!);
  return tracks.map((track) => ({ ...track }));
}

function buildTracks(count: number, spread: number, depth: number): DepthTrack[] {
  const duration = depth + 7;
  const gaps = Array.from({ length: count }, (_, index) => 0.7 + variation(index + 157) * 0.6);
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  let arrival = variation(421);
  const delays = gaps.map((gap) => {
    arrival += gap / total;
    return (arrival % 1) * duration;
  });
  const tracks: DepthTrack[] = [];
  // Score coverage in projection, not distance between world-space anchors.
  // The same screen area is filled at every count; more images subdivide
  // the gaps instead of adding another radial/depth layer.
  const probes = Array.from({ length: 25 }, (_, index) => ({
    x: ((index % 5) - 2) * 0.2,
    y: (Math.floor(index / 5) - 2) * 0.2,
  })).filter((point) => Math.abs(point.x) > 0.2 || Math.abs(point.y) > 0.2);
  const coverage = Array.from({ length: 12 }, () => probes.map(() => 0.5));
  const turns = Array.from({ length: 12 }, (_, step) => {
    const angle = step * 2.399963229728653;
    return { cos: Math.cos(angle), sin: Math.sin(angle) };
  });
  // Zoom, size and fade follow the arrival alone, so every position tried for
  // one image shares them.
  const projectDepth = (delay: number, size: number) =>
    turns.map((_, step) => {
      const phase = (delay / duration + step / 12) % 1;
      const distance = duration - (duration - 0.5) * phase;
      const zoom = (depthLensScale / distance) * depthProjectionScale(distance, duration);
      return {
        zoom,
        size: size * 3.8 * zoom * foregroundSizeScale(phase),
        weight: fadeAt(phase),
      };
    });
  const project = (x: number, y: number, planes: ReturnType<typeof projectDepth>) =>
    planes.map(({ zoom, size, weight }, step) => {
      const { cos, sin } = turns[step];
      return { x: ((x * cos - y * sin) * zoom) / 2, y: (x * sin + y * cos) * zoom, size, weight };
    });
  const projections: ReturnType<typeof project>[] = [];
  const sparsity = clamp((24 - count) / 12, 0, 1);
  for (let index = 0; index < count; index++) {
    const delay = delays[index];
    const size = 1 + variation(index + 79) * 0.3;
    const planes = projectDepth(delay, size);
    // Only arrivals visible together compete for a direction, and only in
    // sparse scenes.
    const neighbors = sparsity
      ? tracks
          .map(({ x, y, delay: otherDelay }) => {
            const gap = Math.abs(delay - otherDelay) / duration;
            const arrivalGap = Math.min(gap, 1 - gap);
            return { x, y, radius: Math.hypot(x, y), overlap: Math.max(0, 1 - arrivalGap / 0.35) };
          })
          .filter((other) => other.overlap > 0)
      : [];
    let best: DepthTrack = { x: spread, y: 0, size: 1, delay };
    let bestPenalty = Infinity;
    let bestProjection: ReturnType<typeof project> = [];
    for (let candidate = 0; candidate < 48; candidate++) {
      const seed = index * 193 + candidate * 2 + 1051;
      const x = (variation(seed) * 2 - 1) * spread * 1.25;
      const y = (variation(seed + 1) * 2 - 1) * spread;
      // Clearance only guarantees that a foreground image exits before its
      // depth wraps. It is not a target radius for placing images.
      const radius = Math.hypot(x, y);
      if (radius < spread * 0.55) continue;
      const projected = project(x, y, planes);
      let penalty = 0;
      let coverageGain = 0;
      for (let step = 0; step < projected.length; step++) {
        const point = projected[step];
        if (point.weight < 0.15 || Math.abs(point.x) > 0.65 || Math.abs(point.y) > 0.65) continue;
        const nearest = coverage[step];
        for (let probe = 0; probe < probes.length; probe++) {
          const target = probes[probe];
          const gap = ((point.x - target.x) * 2) ** 2 + (point.y - target.y) ** 2;
          coverageGain += Math.max(0, nearest[probe] - gap);
        }
        for (const previous of projections) {
          const other = previous[step];
          if (other.weight < 0.15) continue;
          const clearance = (point.size + other.size) * 0.42;
          const separationX = (point.x - other.x) * 2;
          const separationY = point.y - other.y;
          if (Math.abs(separationX) >= clearance || Math.abs(separationY) >= clearance) continue;
          const overlap = Math.max(0, 1 - Math.hypot(separationX, separationY) / clearance);
          penalty += overlap * overlap * Math.min(point.weight, other.weight);
        }
      }
      // Arrivals that are visible together should occupy different angular
      // directions, especially when only a few planes are requested.
      for (const other of neighbors) {
        const cosine = (x * other.x + y * other.y) / (radius * other.radius);
        penalty += Math.max(0, cosine) * other.overlap * 512 * sparsity;
      }
      // Coverage has the same influence per image across counts. Small
      // jitter breaks ties without turning sparse scenes into random clumps.
      penalty = penalty / Math.max(1, tracks.length) - coverageGain * 4;
      penalty += variation(seed + 9031) * 0.015;
      if (penalty < bestPenalty) {
        best = { x, y, size, delay };
        bestPenalty = penalty;
        bestProjection = projected;
      }
    }
    for (let step = 0; step < bestProjection.length; step++) {
      const point = bestProjection[step];
      if (point.weight < 0.15 || Math.abs(point.x) > 0.65 || Math.abs(point.y) > 0.65) continue;
      for (let probe = 0; probe < probes.length; probe++) {
        const target = probes[probe];
        coverage[step][probe] = Math.min(
          coverage[step][probe],
          ((point.x - target.x) * 2) ** 2 + (point.y - target.y) ** 2,
        );
      }
    }
    tracks.push(best);
    projections.push(
      bestProjection.length
        ? bestProjection
        : project(best.x, best.y, projectDepth(best.delay, best.size)),
    );
  }
  disperseTracks(tracks, spread, depth);
  // Keep the complete geometry and depth distribution, but assign source
  // images through an independent permutation. Consecutive/repeated source
  // images must not follow the construction order through depth.
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index--) {
    const swap = Math.floor(variation(index + 7219) * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order.map((index) => tracks[index]);
}

/** Fill the outer sides through depth and rotation, not just isolated frames. */
function disperseTracks(tracks: DepthTrack[], spread: number, depth: number) {
  if (tracks.length < 12) return;
  const phases = 96;
  const turns = 24;
  const span = depth + 7;
  const boxes = [
    [2, 1],
    [1, 1.25],
  ];
  const angles = Array.from({ length: turns }, (_, index) => {
    const angle = (index * Math.PI * 2) / turns;
    return [Math.cos(angle), Math.sin(angle)];
  });
  // One irregular angular slot per plane; depth order is independently mixed.
  // Keeping every azimuth occupied prevents the volume collapsing into trails.
  const slot = (Math.PI * 2) / tracks.length;
  const bearings = tracks.map((_, index) => (index + 0.5) * slot);
  for (let index = bearings.length - 1; index > 0; index--) {
    const swap = Math.floor(variation(index + 31117) * (index + 1));
    [bearings[index], bearings[swap]] = [bearings[swap], bearings[index]];
  }
  // Angular slots and arrival gaps stay fixed during the swap search. Compute
  // their factors once instead of repeating trigonometry in every comparison.
  const bearingSlots = tracks.map((_, index) => index);
  const angularCosts = bearings.map((a) =>
    bearings.map((b) => {
      const cosine = Math.cos(a - b);
      return [
        Math.max(0, cosine - 0.2) ** 2,
        Math.max(0, cosine - 0.866) ** 2,
        Math.max(0, cosine - 0.5) ** 2,
      ];
    }),
  );
  const interval = Math.min(0.45, 2.5 / tracks.length);
  const arrivalCosts = tracks.map((a) =>
    tracks.map((b) => {
      const gap = Math.abs(a.delay - b.delay) / span;
      const separation = Math.min(gap, 1 - gap);
      return {
        narrow: Math.max(0, 1 - separation / interval),
        broad: Math.max(0, 1 - separation / 0.45),
        consecutive: separation < 1.5 / tracks.length,
      };
    }),
  );
  const pairCost = (a: number, b: number, slotA: number, slotB: number) => {
    const angle = angularCosts[slotA][slotB];
    const arrival = arrivalCosts[a][b];
    return (
      angle[0] * arrival.narrow * 40 +
      angle[1] * arrival.broad * 600 +
      (arrival.consecutive ? angle[2] * 8000 : 0)
    );
  };
  for (let pass = 0; pass < 80; pass++) {
    for (let a = 0; a < tracks.length; a++) {
      const b = Math.floor(variation(pass * tracks.length + a + 44107) * tracks.length);
      if (a === b) continue;
      let before = 0,
        after = 0;
      for (let other = 0; other < tracks.length; other++) {
        if (other === a || other === b) continue;
        before +=
          pairCost(a, other, bearingSlots[a], bearingSlots[other]) +
          pairCost(b, other, bearingSlots[b], bearingSlots[other]);
        after +=
          pairCost(a, other, bearingSlots[b], bearingSlots[other]) +
          pairCost(b, other, bearingSlots[a], bearingSlots[other]);
      }
      if (after < before) {
        [bearings[a], bearings[b]] = [bearings[b], bearings[a]];
        [bearingSlots[a], bearingSlots[b]] = [bearingSlots[b], bearingSlots[a]];
      }
    }
  }
  tracks.forEach((track, index) => {
    const radius = Math.hypot(track.x, track.y);
    track.x = Math.cos(bearings[index]) * radius;
    track.y = Math.sin(bearings[index]) * radius;
  });
  const count = tracks.length;
  const radii = tracks.map((track) => Math.hypot(track.x, track.y));
  const scenarios = phases * turns * boxes.length;
  // Images covering each of the four sides of every scenario, and what one
  // more is worth where there are none, one or enough already.
  const counts = new Uint16Array(scenarios * 4);
  const worth = new Uint8Array(count + 1);
  worth[0] = 150;
  worth[1] = 20;
  const planes = tracks.map((track) =>
    Array.from({ length: phases }, (_, step) => {
      const phase = (track.delay / span + step / phases) % 1;
      const distance = span - (span - 0.5) * phase;
      const scale = (depthLensScale / distance) * depthProjectionScale(distance, span);
      const size = track.size * 3.8 * scale * foregroundSizeScale(phase);
      const half = size * 0.25;
      if (fadeAt(phase) < 0.25 || size < 0.06) return [];
      return boxes.map(([width, height], box) => {
        const limitX = width / 2 + half - 0.05;
        const limitY = height / 2 + half - 0.05;
        const sideX = width * 0.25;
        const sideY = height * 0.25;
        return {
          first: (step * boxes.length + box) * turns * 4,
          scale,
          half,
          limitX,
          limitY,
          sideX,
          sideY,
          // Centers outside this range cover no side at any rotation.
          nearest: Math.min(sideX, sideY) - half - 1e-6,
          farthest: Math.hypot(limitX, limitY) + 1e-6,
        };
      });
    }).flat(),
  );
  type Position = { x: number; y: number; radius: number };
  /** List the sides an image covers from this position, and return how many. */
  const cover = ({ x, y, radius }: Position, near: (typeof planes)[number], sides: Uint16Array) => {
    const reachable = near.filter((plane) => {
      const offset = radius * plane.scale;
      return offset > plane.nearest && offset < plane.farthest;
    });
    let length = 0;
    for (let turn = 0; turn < turns; turn++) {
      const [cos, sin] = angles[turn];
      const turnedX = x * cos - y * sin;
      const turnedY = -(x * sin + y * cos);
      for (let i = 0; i < reachable.length; i++) {
        const plane = reachable[i];
        const left = turnedX * plane.scale;
        const top = turnedY * plane.scale;
        if (Math.abs(left) >= plane.limitX || Math.abs(top) >= plane.limitY) continue;
        // Use an inscribed box, so cropped/portrait sources must also
        // occupy the side. A faint speck behind the title does not count.
        const side = plane.first + turn * 4;
        if (left - plane.half < -plane.sideX) sides[length++] = side;
        if (left + plane.half > plane.sideX) sides[length++] = side + 1;
        if (top - plane.half < -plane.sideY) sides[length++] = side + 2;
        if (top + plane.half > plane.sideY) sides[length++] = side + 3;
      }
    }
    return length;
  };
  const work = new Uint16Array(scenarios * 4);
  const place = (position: Position, index: number) => {
    const sides = work.slice(0, cover(position, planes[index], work));
    for (const side of sides) counts[side]++;
    return sides;
  };
  const covered = tracks.map(({ x, y }, index) => place({ x, y, radius: radii[index] }, index));
  const score = ({ x, y, radius }: Position, index: number, sides: Uint16Array, length: number) => {
    let benefit = 0;
    for (let i = 0; i < length; i++) benefit += worth[counts[sides[i]]];
    let trail = 0;
    const arrivals = arrivalCosts[index];
    for (let otherIndex = 0; otherIndex < count; otherIndex++) {
      if (otherIndex === index) continue;
      const other = tracks[otherIndex];
      const cosine = (x * other.x + y * other.y) / (radius * radii[otherIndex]);
      // Every cost below is zero for directions this far apart.
      if (cosine <= 0.2) continue;
      const arrival = arrivals[otherIndex];
      // Balance the whole visible depth window, including across recycling.
      // Separating only consecutive arrivals leaves longer radial queues.
      trail += Math.max(0, cosine - 0.2) ** 2 * arrival.narrow;
      trail += Math.max(0, cosine - 0.866) ** 2 * arrival.broad * 45;
      if (arrival.consecutive) trail += Math.max(0, cosine - 0.5) ** 2 * 200;
      const angularGap = Math.acos(clamp(cosine, -1, 1));
      trail += Math.max(0, 1 - angularGap / ((Math.PI * 1.6) / count)) ** 2 * 0.5;
    }
    return benefit / scenarios - trail * 40;
  };
  // Refinement happens only when constructing the scene. Runtime frames still
  // sample immutable anchors with exactly the same circular/depth clocks.
  for (let pass = 0; pass < 4; pass++) {
    for (let index = 0; index < count; index++) {
      const track = tracks[index];
      const original: Position = { x: track.x, y: track.y, radius: radii[index] };
      let best = original;
      for (const side of covered[index]) counts[side]--;
      let bestScore = score(best, index, covered[index], covered[index].length);
      // Planes whose sides all have enough images cannot change the score.
      const open = planes[index].filter(({ first }) => {
        for (let side = first; side < first + turns * 4; side++) if (counts[side] < 2) return true;
        return false;
      });
      for (let candidate = 0; candidate < 32; candidate++) {
        const seed = index * 173 + pass * 16001 + candidate * 2 + 29021;
        const angle = bearings[index] + (variation(seed) - 0.5) * slot * 0.4;
        const distance = spread * (0.55 + variation(seed + 1) * 1.05);
        const x = Math.cos(angle) * distance;
        const y = Math.sin(angle) * distance;
        const position = { x, y, radius: Math.hypot(x, y) };
        const value = score(position, index, work, cover(position, open, work));
        if (value > bestScore) {
          best = position;
          bestScore = value;
        }
      }
      if (best === original) for (const side of covered[index]) counts[side]++;
      else covered[index] = place(best, index);
      track.x = best.x;
      track.y = best.y;
      radii[index] = best.radius;
    }
  }
}

export type DepthViewport = { width: number; height: number };
export type DepthClock = { travel: number; rotation: number };
export type DepthLayoutOptions = {
  depth: number;
  imageSize: number;
  origin: DepthFieldOrigin;
  emptyStart?: boolean;
};
export type DepthSample = {
  left: number;
  top: number;
  size: number;
  opacity: number;
  distance: number;
};

/** Values shared by every plane in a frame. */
export function prepareDepthProjection(
  clock: DepthClock,
  viewport: DepthViewport,
  options: DepthLayoutOptions,
) {
  const radians = (clock.rotation * Math.PI) / 180;
  const [anchorX, anchorY] = depthOrigins[options.origin] ?? depthOrigins.center;
  return {
    span: options.depth + 7,
    travel: Math.max(0, clock.travel),
    lens: Math.max(0, Math.min(viewport.width, viewport.height)) * depthLensScale,
    cos: Math.cos(radians),
    sin: Math.sin(radians),
    originX: viewport.width * anchorX,
    originY: viewport.height * anchorY,
    imageSize: clamp(options.imageSize, 0.3, 8),
    emptyStart: options.emptyStart === true,
  };
}

const fadeStops = [
  [0, 0],
  [0.12, 0.1],
  [0.3, 0.23],
  [0.5, 0.5],
  [0.72, 0.84],
  [0.94, 1],
  [0.999, 1],
  [1, 0],
];
function fadeAt(progress: number) {
  for (let index = 1; index < fadeStops.length; index++) {
    const [end, value] = fadeStops[index];
    if (progress > end) continue;
    const [start, previous] = fadeStops[index - 1];
    return previous + ((value - previous) * (progress - start)) / (end - start);
  }
  return 0;
}

/** Both displacement and growth accelerate toward the viewer through depth. */
export function depthProjectionScale(distance: number, span: number) {
  return ((span * 0.4) / distance) ** 0.5;
}

function foregroundSizeScale(phase: number) {
  const progress = clamp((phase - 0.35) / 0.5, 0, 1);
  return 0.75 + 1.05 * progress * progress * (3 - 2 * progress);
}

/** A frame is derived from immutable anchors and clocks, without advancing planes. */
export function sampleTrack(
  track: DepthTrack,
  clock: DepthClock,
  viewport: DepthViewport,
  options: DepthLayoutOptions,
) {
  return sampleTrackInto(track, prepareDepthProjection(clock, viewport, options), {
    left: 0,
    top: 0,
    size: 0,
    opacity: 0,
    distance: 0,
  });
}

/** Reuse the projection and output record instead of allocating per image. */
export function sampleTrackInto(
  track: DepthTrack,
  projection: ReturnType<typeof prepareDepthProjection>,
  result: DepthSample,
) {
  const { span } = projection;
  const travel = projection.travel + track.delay;
  // On entrance, introduce each plane at its first distant arrival. Showing
  // its pre-existing cycle phase would reveal foreground images immediately.
  // Once introduced, its normal projection and recycling remain unchanged.
  if (projection.emptyStart && travel < span) {
    result.left = projection.originX;
    result.top = projection.originY;
    result.size = 0;
    result.opacity = 0;
    result.distance = span;
    return result;
  }
  const phase = travel / span - Math.floor(travel / span);
  const distance = span - (span - 0.5) * phase;
  const zoom = projection.lens / distance;
  // Rotate immutable anchors with one uniform screen scale. An aspect stretch
  // after rotation turns circular orbits into ellipses; animated local drifts
  // also distort their radius.
  const x = track.x;
  const y = track.y;
  const horizontal = x * projection.cos - y * projection.sin;
  const vertical = x * projection.sin + y * projection.cos;
  // One perspective projection brings distant images together behind the
  // title and expands both their position and size as they approach. A fixed
  // screen-space offset would turn this into an orbit around an empty center.
  const fieldScale = zoom * depthProjectionScale(distance, span);
  const size = track.size * projection.imageSize * fieldScale * foregroundSizeScale(phase);
  result.left = projection.originX + horizontal * fieldScale - size / 2;
  result.top = projection.originY - vertical * fieldScale - size / 2;
  result.size = size;
  result.opacity = fadeAt(phase);
  result.distance = distance;
  return result;
}

/** A smooth entry pulse with a short rise and a three-times-longer slowdown. */
export function entryTravel(elapsed: number, duration: number, speed: number, burst: number) {
  const time = Math.max(0, elapsed);
  if (duration <= 0) return time * speed;
  const rise = duration * 0.25;
  const fall = duration - rise;
  const entryTime = Math.min(time, duration);
  const tail = Math.max(0, entryTime - rise);
  // Integrate the two half-cosine speed curves exactly. Velocity and its
  // slope match at the peak and return smoothly to drift after the tail.
  const pulse =
    entryTime <= rise
      ? (entryTime - (rise / Math.PI) * Math.sin((Math.PI * entryTime) / rise)) / 2
      : (rise + tail + (fall / Math.PI) * Math.sin((Math.PI * tail) / fall)) / 2;
  return speed * time + Math.max(0, burst - speed) * pulse;
}

/** Rotation follows the same entrance speed multiplier as forward travel. */
export function entryRotationTravel(elapsed: number, duration: number, speed = 5, burst = 70) {
  // A zero drift speed still permits rotation-only scenes. Use the normal
  // drift reference for their entrance rather than dividing by zero.
  const referenceSpeed = speed > 0 ? speed : 4;
  return entryTravel(elapsed, duration, referenceSpeed, burst) / referenceSpeed;
}

/** Exact decay integral keeps scroll impulses consistent across frame rates. */
export function scrollTravel(impulse: number, elapsed: number) {
  const remaining = Math.exp(-3.5 * Math.max(0, elapsed));
  return { remaining: impulse * remaining, travel: (impulse * (1 - remaining)) / 3.5 };
}

/** Ease into a scroll impulse without introducing frame-rate-dependent motion. */
export function smoothScrollTravel(impulse: number, velocity: number, elapsed: number) {
  const time = Math.max(0, elapsed);
  const decay = scrollTravel(impulse, time);
  const attack = Math.exp(-18 * time);
  const response = (18 * impulse) / (18 - 3.5);
  const velocityTravel = (velocity * -Math.expm1(-18 * time)) / 18;
  const responseTravel = response * (-Math.expm1(-3.5 * time) / 3.5 + Math.expm1(-18 * time) / 18);
  return {
    remaining: decay.remaining,
    velocity: velocity * attack + response * (Math.exp(-3.5 * time) - attack),
    travel: velocityTravel + responseTravel,
  };
}
