import type { Plate } from './chain-plate';

// Position-based dynamics in small substeps. Every bead is a particle and the
// badge is a rigid plate with its real balance point and inertia. Nothing is
// keyframed: the fall, the catch, the swing and the drape come out of gravity,
// links of limited length and contacts with the metal.
// World axes: x right, y down, z towards the viewer. Lengths in badge units.

export type Vec3 = [number, number, number];
/** Column-major 3x3 matrix, ready for WebGL. */
export type Mat3 = Float64Array;

export interface ChainOptions {
  plate: Plate;
  depth: number;
  bead: number;
  gravity: number;
  /** Badge hanging from the chain, or chain loose on a badge that stays put. */
  hold: 'chain' | 'badge';
  /** Height of the fixed end above the hole. Only used when the chain holds. */
  drop: number;
  /** Beads in the loose loop. */
  loop: number;
  /** Angle between the two strands, in degrees. At 0 they run side by side. */
  spread?: number;
}

// Real ball chain: links let two beads almost touch, and stop them at 1.28
// diameters. A joint can only bend so far before the link meets the shell.
const pitch = 1.28;
const slack = 1.05;
const bend = 2.18;
const badgeMass = 60;
const friction = 0.22;
const substep = 1 / 960;
const handSpeed = 700;
export const maxSpread = 45;

export const linkPitch = (bead: number) => 2 * bead * pitch;

export function matrixFrom([x, y, z, w]: number[], out: Mat3 = new Float64Array(9)) {
  out[0] = 1 - 2 * (y * y + z * z);
  out[1] = 2 * (x * y + z * w);
  out[2] = 2 * (x * z - y * w);
  out[3] = 2 * (x * y - z * w);
  out[4] = 1 - 2 * (x * x + z * z);
  out[5] = 2 * (y * z + x * w);
  out[6] = 2 * (x * z + y * w);
  out[7] = 2 * (y * z - x * w);
  out[8] = 1 - 2 * (x * x + y * y);
  return out;
}

export function quaternionFrom(m: ArrayLike<number>): number[] {
  const trace = m[0] + m[4] + m[8];
  let q: number[];
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    q = [(m[5] - m[7]) / s, (m[6] - m[2]) / s, (m[1] - m[3]) / s, s / 4];
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    q = [s / 4, (m[1] + m[3]) / s, (m[6] + m[2]) / s, (m[5] - m[7]) / s];
  } else if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[6] - m[2]) / s];
  } else {
    const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
    q = [(m[6] + m[2]) / s, (m[5] + m[7]) / s, s / 4, (m[1] - m[3]) / s];
  }
  const n = Math.hypot(...q);
  return q.map((v) => v / n);
}

export type Chain = ReturnType<typeof createChain>;

export function createChain(options: ChainOptions) {
  const { plate, depth, bead, hold } = options;
  let gravity = options.gravity;
  const { mass, tab } = plate;
  const hanging = hold === 'chain';
  const half = Math.max(0.8, depth / 2);
  const step = linkPitch(bead);
  const minLink = 2 * bead * slack;
  const minBend = 2 * bead * bend;

  // The strands leave the hole on both faces and run up side by side.
  const side = half + bead * 1.02;
  const seatY = tab.y - tab.hole + bead;
  const around = 2 * side;
  // Open strands need more chain to reach the same height.
  const reachUp = options.drop / Math.cos((maxSpread / 360) * Math.PI);
  const count = hanging
    ? Math.max(8, Math.round((2 * reachUp + around) / step / 2) * 2 + 1)
    : options.loop;
  const middle = count >> 1;
  const p = new Float64Array(count * 3);
  const previous = new Float64Array(count * 3);
  const v = new Float64Array(count * 3);
  // A direction across the chain per bead, carried along so seams never jump.
  const spin = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963;
    spin[i * 3] = Math.cos(a);
    spin[i * 3 + 2] = Math.sin(a);
  }
  // The coupling that closes the chain sits above the ring on the front strand,
  // with its slot turned towards the viewer.
  const clasp = Math.max(2, middle - 5);
  spin.set([0.62, 0, 0.78], clasp * 3);

  const x: Vec3 = [0, 0, 0];
  let q = [0, 0, 0, 1];
  const velocity: Vec3 = [0, 0, 0];
  const omega: Vec3 = [0, 0, 0];
  const oldX: Vec3 = [0, 0, 0];
  let oldQ = q;
  const R = matrixFrom(q);
  const oldR = matrixFrom(q);

  // Principal inertia of a flat plate. Loose badges do not move on their own.
  const thick = depth ** 2 / 12;
  const invMass = hanging ? 1 / badgeMass : 0;
  const invInertia: Vec3 = [
    invMass / (mass.yy + thick),
    invMass / (mass.xx + thick),
    invMass / (mass.xx + mass.yy),
  ];

  const turning = 1 / (mass.xx + thick);
  let trim = 0;
  let anchorY = 0;
  let anchorRest = 0;
  let anchorSpeed = 0;
  let anchored = hanging;
  let anchorX = 0;
  // Each strand leans by half of the spread, the front one to the left.
  const leanOf = (spread: number) => (Math.max(0, Math.min(maxSpread, spread)) / 360) * Math.PI;
  let lean = leanOf(options.spread ?? 0);
  let leanTo = lean;
  let gap = 0;
  let quiet = 0;
  let raising = false;
  let lull = 0;
  let pose: { from: number[]; to: number[] } | undefined;
  let grab:
    | {
        index: number;
        local: Vec3;
        right: Vec3;
        down: Vec3;
        target: [number, number];
        hand: [number, number];
      }
    | undefined;

  function refresh() {
    const n = Math.hypot(q[0], q[1], q[2], q[3]);
    q = [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
    matrixFrom(q, R);
  }
  /** Turn by a small rotation given in the badge's own axes. */
  function turn(ax: number, ay: number, az: number) {
    const [bx, by, bz, bw] = q;
    q = [
      bx + 0.5 * (bw * ax + by * az - bz * ay),
      by + 0.5 * (bw * ay + bz * ax - bx * az),
      bz + 0.5 * (bw * az + bx * ay - by * ax),
      bw - 0.5 * (bx * ax + by * ay + bz * az),
    ];
    refresh();
  }

  /** Move point `local` of the badge along the world direction n. */
  function pushBadge(local: Vec3, nx: number, ny: number, nz: number, amount: number) {
    const lx = R[0] * nx + R[1] * ny + R[2] * nz;
    const ly = R[3] * nx + R[4] * ny + R[5] * nz;
    const lz = R[6] * nx + R[7] * ny + R[8] * nz;
    x[0] += nx * amount * invMass;
    x[1] += ny * amount * invMass;
    x[2] += nz * amount * invMass;
    turn(
      (local[1] * lz - local[2] * ly) * invInertia[0] * amount,
      (local[2] * lx - local[0] * lz) * invInertia[1] * amount,
      (local[0] * ly - local[1] * lx) * invInertia[2] * amount,
    );
  }
  function badgeWeight(local: Vec3, nx: number, ny: number, nz: number) {
    if (!invMass) return 0;
    const lx = R[0] * nx + R[1] * ny + R[2] * nz;
    const ly = R[3] * nx + R[4] * ny + R[5] * nz;
    const lz = R[6] * nx + R[7] * ny + R[8] * nz;
    return (
      invMass +
      (local[1] * lz - local[2] * ly) ** 2 * invInertia[0] +
      (local[2] * lx - local[0] * lz) ** 2 * invInertia[1] +
      (local[0] * ly - local[1] * lx) ** 2 * invInertia[2]
    );
  }

  const falling = () => hanging && !anchored;
  const pinned = (i: number) => anchored && (i === 0 || i === count - 1);
  function separate(i: number, j: number, min: number, max: number) {
    const a = i * 3,
      b = j * 3;
    const dx = p[b] - p[a],
      dy = p[b + 1] - p[a + 1],
      dz = p[b + 2] - p[a + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= min * min && d2 <= max * max) return;
    const d = Math.sqrt(d2) || 1e-6;
    const wa = pinned(i) ? 0 : 1,
      wb = pinned(j) ? 0 : 1;
    if (!(wa + wb)) return;
    const s = (d - (d < min ? min : max)) / d / (wa + wb);
    p[a] += dx * s * wa;
    p[a + 1] += dy * s * wa;
    p[a + 2] += dz * s * wa;
    p[b] -= dx * s * wb;
    p[b + 1] -= dy * s * wb;
    p[b + 2] -= dz * s * wb;
  }

  // A hard jerk needs more passes than a long chain gets, and it would stretch
  // like rubber. Nothing can be further from the fixed end than its own chain.
  const straight = ((count - 1) * step - around) / 2;
  function hang() {
    const down = anchorY >= anchorRest;
    gap = straight * Math.sin(lean);
    anchorRest = seatY - straight * Math.cos(lean);
    if (down) anchorY = anchorRest;
  }
  /**
   * Direction from a point to the ceiling along both strands. Returns how much
   * further the point is than the chain can reach.
   */
  function towardsCeiling(px: number, py: number, pz: number, out: Vec3) {
    const left = anchorX - gap - px,
      right = anchorX + gap - px,
      dy = anchorY - py;
    const a = Math.hypot(left, dy, pz) || 1,
      b = Math.hypot(right, dy, pz) || 1;
    out[0] = left / a + right / b;
    out[1] = dy / a + dy / b;
    out[2] = -pz / a - pz / b;
    const n = Math.hypot(out[0], out[1], out[2]) || 1;
    for (let c = 0; c < 3; c++) out[c] /= n;
    return (a + b - 2 * straight) / n;
  }
  function tether() {
    for (let i = 1; i + 1 < count; i++) {
      const front = i <= middle;
      const end = (front ? 0 : count - 1) * 3;
      const k = i * 3;
      const max = (front ? i : count - 1 - i) * step * 1.01;
      const dx = p[k] - p[end],
        dy = p[k + 1] - p[end + 1],
        dz = p[k + 2] - p[end + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= max * max) continue;
      const s = max / Math.sqrt(d2);
      p[k] = p[end] + dx * s;
      p[k + 1] = p[end + 1] + dy * s;
      p[k + 2] = p[end + 2] + dz * s;
    }
    tetherRing();
  }
  /** The same for the point of the hole that hangs from the chain. */
  function tetherRing(excess = 0) {
    const toX = anchorX - x[0],
      toY = anchorY - x[1],
      toZ = -x[2];
    const inX = R[0] * toX + R[1] * toY + R[2] * toZ - ring[0];
    const inY = R[3] * toX + R[4] * toY + R[5] * toZ - ring[1];
    const n = tab.hole / (Math.hypot(inX, inY) || 1);
    contact[0] = ring[0] + inX * n;
    contact[1] = ring[1] + inY * n;
    contact[2] = 0;
    const reached =
      towardsCeiling(
        x[0] + R[0] * contact[0] + R[3] * contact[1],
        x[1] + R[1] * contact[0] + R[4] * contact[1],
        x[2] + R[2] * contact[0] + R[5] * contact[1],
        up,
      ) -
      bead * 0.4;
    const over = Math.max(reached, excess);
    if (over <= 0) return;
    pushBadge(contact, up[0], up[1], up[2], over / badgeWeight(contact, up[0], up[1], up[2]));
  }

  const contact: Vec3 = [0, 0, 0];
  const reach =
    Math.max(
      Math.hypot(plate.bounds[0] - mass.x, plate.bounds[1] - mass.y),
      Math.hypot(plate.bounds[2] - mass.x, plate.bounds[1] - mass.y),
      Math.hypot(plate.bounds[0] - mass.x, plate.bounds[3] - mass.y),
      Math.hypot(plate.bounds[2] - mass.x, plate.bounds[3] - mass.y),
    ) +
    half +
    bead;
  const round = Math.min(0.9, half * 0.6);
  const wire = bead * 0.3;

  // Bead against the extruded plate with rounded edges, including the inside
  // of the hole. The reaction moves and turns the badge.
  function collide(i: number) {
    const k = i * 3;
    const wx = p[k] - x[0],
      wy = p[k + 1] - x[1],
      wz = p[k + 2] - x[2];
    if (wx * wx + wy * wy + wz * wz > reach * reach) return;
    const lz = R[6] * wx + R[7] * wy + R[8] * wz;
    if (Math.abs(lz) > half + bead) return;
    const lx = R[0] * wx + R[1] * wy + R[2] * wz;
    const ly = R[3] * wx + R[4] * wy + R[5] * wz;
    const px = lx + mass.x,
      py = ly + mass.y;
    const flat = plate.distance(px, py);
    if (flat > bead) return;
    const a = flat + round,
      b = Math.abs(lz) - half + round;
    const outerA = Math.max(a, 0),
      outerB = Math.max(b, 0);
    const corner = Math.hypot(outerA, outerB);
    const d = Math.min(Math.max(a, b), 0) + corner - round;
    if (d >= bead) return;
    let na = corner > 0 ? outerA / corner : a > b ? 1 : 0;
    const nb = corner > 0 ? outerB / corner : a > b ? 0 : 1;
    let gx = 0,
      gy = 0;
    if (na > 0) {
      const e = 0.2;
      gx = plate.distance(px + e, py) - plate.distance(px - e, py);
      gy = plate.distance(px, py + e) - plate.distance(px, py - e);
      const g = Math.hypot(gx, gy);
      if (g < 1e-6) na = 0;
      else {
        gx /= g;
        gy /= g;
      }
    }
    const nlx = gx * na,
      nly = gy * na,
      nlz = nb * Math.sign(lz || 1);
    contact[0] = lx - nlx * d;
    contact[1] = ly - nly * d;
    contact[2] = lz - nlz * d;
    const nx = R[0] * nlx + R[3] * nly + R[6] * nlz;
    const ny = R[1] * nlx + R[4] * nly + R[7] * nlz;
    const nz = R[2] * nlx + R[5] * nly + R[8] * nlz;
    const weight = pinned(i) ? 0 : 1;
    const total = weight + badgeWeight(contact, nx, ny, nz);
    if (!total) return;
    const push = (bead - d) / total;
    p[k] += nx * push * weight;
    p[k + 1] += ny * push * weight;
    p[k + 2] += nz * push * weight;
    if (invMass) pushBadge(contact, nx, ny, nz, -push);

    // Coulomb friction on the sliding of this substep.
    const slide = (axis: number) =>
      p[k + axis] -
      previous[k + axis] -
      (x[axis] +
        R[axis] * contact[0] +
        R[3 + axis] * contact[1] +
        R[6 + axis] * contact[2] -
        oldX[axis] -
        oldR[axis] * contact[0] -
        oldR[3 + axis] * contact[1] -
        oldR[6 + axis] * contact[2]);
    let sx = slide(0),
      sy = slide(1),
      sz = slide(2);
    const along = sx * nx + sy * ny + sz * nz;
    sx -= along * nx;
    sy -= along * ny;
    sz -= along * nz;
    const length = Math.hypot(sx, sy, sz);
    if (length < 1e-9) return;
    sx /= length;
    sy /= length;
    sz /= length;
    const drag = weight + badgeWeight(contact, sx, sy, sz);
    const stop = Math.min(length / drag, friction * push);
    p[k] -= sx * stop * weight;
    p[k + 1] -= sy * stop * weight;
    p[k + 2] -= sz * stop * weight;
    if (invMass) pushBadge(contact, sx, sy, sz, stop);
  }

  // The wire between two beads against the ring. On a thin badge the beads end
  // up on both faces and only the wire holds it. Lengths in the badge's axes.
  const middleWall = (tab.hole + tab.radius) / 2;
  // The wire that runs through the hole, from the front to the back. The chain
  // is a closed loop until it is let go, so it can never leave the ring.
  let threaded = middle - 1;
  const local = (i: number, axis: number) => {
    const k = (i % count) * 3;
    return (
      R[axis * 3] * (p[k] - x[0]) +
      R[axis * 3 + 1] * (p[k + 1] - x[1]) +
      R[axis * 3 + 2] * (p[k + 2] - x[2])
    );
  };
  /** Find the wire in the hole again after the chain has moved. */
  function follow() {
    for (let d = 0; d <= middle; d++)
      for (const i of [(threaded + d) % count, (threaded - d + count) % count]) {
        const z1 = local(i, 2),
          z2 = local(i + 1, 2);
        if (z1 <= 0 || z2 > 0) continue;
        const t = z1 / (z1 - z2);
        const u = local(i, 0) * (1 - t) + local(i + 1, 0) * t - ring[0],
          w = local(i, 1) * (1 - t) + local(i + 1, 1) * t - ring[1];
        if (Math.hypot(u, w) > tab.radius) continue;
        threaded = i;
        return true;
      }
    return false;
  }
  function thread(i: number) {
    const a = i * 3,
      b = ((i + 1) % count) * 3;
    const ax = p[a] - x[0],
      ay = p[a + 1] - x[1],
      az = p[a + 2] - x[2];
    if (i !== threaded && ax * ax + ay * ay + az * az > (reach + step) ** 2) return;
    const bx = p[b] - x[0],
      by = p[b + 1] - x[1],
      bz = p[b + 2] - x[2];
    const x1 = R[0] * ax + R[1] * ay + R[2] * az - ring[0],
      y1 = R[3] * ax + R[4] * ay + R[5] * az - ring[1],
      z1 = R[6] * ax + R[7] * ay + R[8] * az;
    const x2 = R[0] * bx + R[1] * by + R[2] * bz - ring[0],
      y2 = R[3] * bx + R[4] * by + R[5] * bz - ring[1],
      z2 = R[6] * bx + R[7] * by + R[8] * bz;
    const dx = x2 - x1,
      dy = y2 - y1;

    if (z1 > 0 !== z2 > 0) {
      const t = z1 / (z1 - z2);
      const u = x1 + dx * t,
        w = y1 + dy * t;
      let gx = -u,
        gy = -w;
      let g = Math.hypot(gx, gy);
      let flat = tab.hole - g;
      // Inside the wall of the ring the way out is always back into the hole.
      if (g > (tab.hole + 3 * tab.radius) / 4 && (i !== threaded || falling())) {
        const px = u + tab.x,
          py = w + tab.y,
          e = 0.2;
        flat = plate.distance(px, py);
        gx = plate.distance(px + e, py) - plate.distance(px - e, py);
        gy = plate.distance(px, py + e) - plate.distance(px, py - e);
        g = Math.hypot(gx, gy);
      }
      if (flat < wire && g > 1e-6)
        bearing(a, b, t, u + ring[0], w + ring[1], 0, gx / g, gy / g, 0, wire - flat);
      return;
    }
    // Both beads on the same side: the wire may still cut across the wall.
    const c1 = x1 * x1 + y1 * y1 - middleWall ** 2,
      c2 = x2 * x2 + y2 * y2 - middleWall ** 2;
    if (c1 > 0 === c2 > 0) return;
    const qa = dx * dx + dy * dy,
      qb = x1 * dx + y1 * dy;
    const t = (Math.sqrt(Math.max(0, qb * qb - qa * c1)) * (c1 < 0 ? 1 : -1) - qb) / qa;
    const z = z1 + (z2 - z1) * t;
    const over = half + wire - Math.abs(z);
    if (over > 0)
      bearing(a, b, t, x1 + dx * t + ring[0], y1 + dy * t + ring[1], z, 0, 0, z < 0 ? -1 : 1, over);
  }
  /** Part the wire and the badge along a direction given in the badge's axes. */
  function bearing(
    a: number,
    b: number,
    t: number,
    lx: number,
    ly: number,
    lz: number,
    dx: number,
    dy: number,
    dz: number,
    gap: number,
  ) {
    contact[0] = lx;
    contact[1] = ly;
    contact[2] = lz;
    const nx = R[0] * dx + R[3] * dy + R[6] * dz;
    const ny = R[1] * dx + R[4] * dy + R[7] * dz;
    const nz = R[2] * dx + R[5] * dy + R[8] * dz;
    const wa = pinned(a / 3) ? 0 : 1 - t,
      wb = pinned(b / 3) ? 0 : t;
    const total = wa * wa + wb * wb + badgeWeight(contact, nx, ny, nz);
    if (!total) return;
    const push = gap / total;
    p[a] += nx * push * wa;
    p[a + 1] += ny * push * wa;
    p[a + 2] += nz * push * wa;
    p[b] += nx * push * wb;
    p[b + 1] += ny * push * wb;
    p[b + 2] += nz * push * wb;
    if (invMass) pushBadge(contact, nx, ny, nz, -push);
  }

  function pull(h: number) {
    if (!grab) return;
    const { index, local, right, down, target, hand } = grab;
    // A hand has a top speed. A pointer that jumps does not.
    const ahead = Math.hypot(target[0] - hand[0], target[1] - hand[1]);
    const follow = Math.min(1, (handSpeed * h) / (ahead || 1));
    for (let c = 0; c < 2; c++) hand[c] += (target[c] - hand[c]) * follow;
    for (let axis = 0; axis < 2; axis++) {
      const [nx, ny, nz] = axis ? down : right;
      if (index >= 0) {
        const k = index * 3;
        const gap = hand[axis] - (p[k] * nx + p[k + 1] * ny + p[k + 2] * nz);
        const limit = badgeMass * 9000 * h * h;
        const s = Math.max(-limit, Math.min(limit, gap / (1 + 1 / (2600 * h * h))));
        p[k] += nx * s;
        p[k + 1] += ny * s;
        p[k + 2] += nz * s;
      } else {
        const px = x[0] + R[0] * local[0] + R[3] * local[1] + R[6] * local[2];
        const py = x[1] + R[1] * local[0] + R[4] * local[1] + R[7] * local[2];
        const pz = x[2] + R[2] * local[0] + R[5] * local[1] + R[8] * local[2];
        const gap = hand[axis] - (px * nx + py * ny + pz * nz);
        const limit = badgeMass * 12000 * h * h;
        const s = gap / (badgeWeight(local, nx, ny, nz) + 1 / (badgeMass * 420 * h * h));
        pushBadge(local, nx, ny, nz, Math.max(-limit, Math.min(limit, s)));
      }
    }
  }

  function advance(h: number, progress: number) {
    previous.set(p);
    const air = Math.exp(-0.55 * h);
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      if (pinned(i)) continue;
      v[k + 1] += gravity * h;
      for (let c = 0; c < 3; c++) p[k + c] += (v[k + c] *= air) * h;
    }
    oldX[0] = x[0];
    oldX[1] = x[1];
    oldX[2] = x[2];
    oldQ = q;
    oldR.set(R);
    if (hanging) {
      const held = grab && grab.index < 0;
      // Dry friction in the links takes over once the swing is small.
      const calm = 3 * Math.exp(-Math.hypot(velocity[0], velocity[1], velocity[2]) / 12);
      const linear = Math.exp(-(held ? 5 : 0.6 + calm) * h);
      const angular = Math.exp(-(held ? 5 : 1.1 + calm) * h);
      velocity[1] += gravity * h;
      // The twisted pair of strands slowly unwinds until the face looks ahead.
      const yaw = Math.atan2(R[6], R[8]);
      if (anchored) {
        // Open strands pull the two faces apart and would turn the badge
        // sideways. Take that turn out, then trim what the estimate misses.
        const caught = anchorY >= anchorRest;
        const twist = caught ? gravity * Math.tan(lean) * side * 0.7 * turning * Math.cos(yaw) : 0;
        if (!lean) trim *= Math.exp(-4 * h);
        else if (caught && !grab) trim = Math.max(-4, Math.min(4, trim + 2 * yaw * h));
        const face = 7 * Math.max(-1.3, Math.min(1.3, yaw)) + trim - twist;
        omega[1] -= (face + 0.9 * omega[1]) * h;
      }
      for (let c = 0; c < 3; c++) {
        x[c] += (velocity[c] *= linear) * h;
        omega[c] *= angular;
      }
      const [ox, oy, oz] = omega;
      turn(
        (R[0] * ox + R[1] * oy + R[2] * oz) * h,
        (R[3] * ox + R[4] * oy + R[5] * oz) * h,
        (R[6] * ox + R[7] * oy + R[8] * oz) * h,
      );
    } else if (pose) {
      const { from, to } = pose;
      q = from.map((value, c) => value + (to[c] - value) * progress);
      refresh();
      place();
    }

    if (anchored) {
      if (lean !== leanTo) {
        lean += (leanTo - lean) * (1 - Math.exp(-7 * h));
        if (Math.abs(leanTo - lean) < 1e-4) lean = leanTo;
        hang();
      }
      if (anchorY < anchorRest) {
        // Fall freely, then brake like a hand that catches the end.
        const room = anchorRest - anchorY;
        anchorSpeed = Math.min(anchorSpeed + gravity * h, Math.sqrt(5 * gravity * room) + 2);
        anchorY = Math.min(anchorRest, anchorY + anchorSpeed * h);
      }
      for (const [i, z, open] of [
        [0, side, -gap],
        [count - 1, -side, gap],
      ]) {
        p[i * 3] = anchorX + open;
        p[i * 3 + 1] = anchorY;
        p[i * 3 + 2] = z;
      }
    }
    pull(h);
    if (freeing) {
      // Count the way around the ring too, or the chain would end up stretched.
      if (hanging) {
        plan();
        tetherRing((spans[0] + spans[1]) / 2 - straight);
      }
      glide(h);
    } else constrain();

    const inverse = 1 / h;
    for (let k = 0; k < p.length; k++) v[k] = (p[k] - previous[k]) * inverse;
    if (!hanging) return;
    const before = tension();
    for (let c = 0; c < 3; c++) velocity[c] = (x[c] - oldX[c]) * inverse;
    const [ax, ay, az, aw] = q,
      [bx, by, bz, bw] = oldQ;
    const sign = ax * bx + ay * by + az * bz + aw * bw < 0 ? -2 : 2;
    omega[0] = (-aw * bx + ax * bw - ay * bz + az * by) * sign * inverse;
    omega[1] = (-aw * by + ay * bw - az * bx + ax * bz) * sign * inverse;
    omega[2] = (-aw * bz + az * bw - ax * by + ay * bx) * sign * inverse;
    // A chain is not a spring. When it goes taut it stops the ring, and the
    // energy is lost in the links instead of throwing the badge back up.
    if (!anchored || anchorY < anchorRest || (grab && grab.index >= 0)) return;
    const recoil = tension() - Math.max(0, before);
    if (recoil > 0) brake(recoil * 0.92);
  }

  function constrain() {
    // Sweep from the fixed ends to the badge and back, so tension crosses the
    // whole chain in a single substep.
    for (let i = 0; i < middle; i++) {
      separate(i, i + 1, minLink, step);
      separate(count - 1 - i, count - 2 - i, minLink, step);
    }
    for (let i = 0; i + 2 < count; i++) separate(i, i + 2, minBend, Infinity);
    if (!hanging) {
      separate(count - 1, 0, minLink, step);
      separate(count - 2, 0, minBend, Infinity);
      separate(count - 1, 1, minBend, Infinity);
    }
    const touch = 2 * bead;
    for (let i = 0; i < count; i++)
      for (let j = i + 3; j < count; j++) {
        const dy = p[j * 3 + 1] - p[i * 3 + 1];
        if (dy < touch && dy > -touch) separate(i, j, touch, Infinity);
      }
    for (let i = middle; i > 0; i--) {
      separate(i, i - 1, minLink, step);
      separate(count - 1 - i, count - i, minLink, step);
    }
    if (anchored) tether();
    for (let i = 0; i < count; i++) collide(i);
    follow();
    // Its two ends meet at the fixed point until they are let go.
    const links = falling() ? count - 1 : count;
    for (let i = 0; i < links; i++) thread(i);
  }

  // Untangling. A chain can end up wound around the ring, the badge or itself,
  // and gravity alone does not always get it out. Every bead then slides to
  // where it hangs on a free chain, while the badge keeps falling and swinging.
  let freeing = 0;
  let stuck = 0;
  let mess = 0;
  const offset = new Float64Array(count * 3);
  const seat: Vec3 = [0, 0, 0];
  const exits: [Vec3, Vec3] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const ends: [Vec3, Vec3] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const sags: [Vec3, Vec3] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const spans = [0, 0];
  // How far a free chain runs through the ring, since off center one strand is
  // longer, and how far this one still has to run to get there.
  let slid = 0;
  let slide = 0;
  let run = 0;
  /** Both strands of a free chain, for the present place of the ring. */
  function plan() {
    const toX = anchorX - x[0],
      toY = anchorY - x[1],
      toZ = -x[2];
    const inX = R[0] * toX + R[1] * toY + R[2] * toZ - ring[0];
    const inY = R[3] * toX + R[4] * toY + R[5] * toZ - ring[1];
    const n = (tab.hole - bead) / (Math.hypot(inX, inY) || 1);
    const lx = ring[0] + inX * n,
      ly = ring[1] + inY * n;
    for (let c = 0; c < 3; c++) seat[c] = x[c] + R[c] * lx + R[3 + c] * ly;
    for (const strand of [0, 1]) {
      const sign = 1 - 2 * strand;
      const from = exits[strand],
        to = ends[strand];
      for (let c = 0; c < 3; c++) from[c] = seat[c] + R[6 + c] * side * sign;
      to[0] = anchorX - gap * sign;
      to[1] = anchorY;
      to[2] = side * sign;
      spans[strand] = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    }
    slid = (spans[0] - spans[1]) / 2;
    run = Math.max(side - straight, Math.min(straight - side, slid + slide));
    for (const strand of [0, 1]) {
      const sign = 1 - 2 * strand;
      const length = straight + run * sign;
      // What is left over hangs in a bow, outwards at first and then down.
      const spare = Math.sqrt(Math.max(0, length * length - spans[strand] ** 2));
      const down = 1.6 * (1 - Math.min(1, spans[strand] / length));
      const size = (0.55 * spare) / Math.hypot(0.5, down, 0.8);
      sags[strand][0] = -0.5 * sign * size;
      sags[strand][1] = down * size;
      sags[strand][2] = 0.8 * sign * size;
    }
  }
  const spot: Vec3 = [0, 0, 0];
  /** Place of a bead on the free chain. */
  function freeSpot(i: number) {
    if (!hanging) return standing(i);
    const along = (i - middle) * step - run;
    const strand = along > 0 ? 1 : 0;
    const s = Math.abs(along);
    const from = exits[strand],
      to = ends[strand];
    if (s <= side) for (let c = 0; c < 3; c++) spot[c] = seat[c] + ((from[c] - seat[c]) * s) / side;
    else {
      const t = (s - side) / (straight + run * (1 - 2 * strand));
      const bow = Math.sin(Math.PI * t);
      for (let c = 0; c < 3; c++) spot[c] = from[c] + (to[c] - from[c]) * t + sags[strand][c] * bow;
    }
  }
  /** Place of a bead in a closed loop that stands over the ring. */
  function standing(i: number) {
    const radius = (count * step * 0.985) / (2 * Math.PI);
    const fall = 0.5;
    const a = ((i - middle) / count) * 2 * Math.PI;
    const rise = radius * (1 - Math.cos(a));
    const lx = tab.x + rise * Math.sin(fall),
      ly = seatY - rise * Math.cos(fall) - 0.2,
      lz = -radius * Math.sin(a);
    for (let c = 0; c < 3; c++) spot[c] = R[c] * lx + R[3 + c] * ly + R[6 + c] * lz;
  }
  function untangle() {
    if (freeing) return;
    slide = 0;
    plan();
    // Start with the bead that is in the hole now, and let the chain run.
    const z1 = local(threaded, 2),
      z2 = local(threaded + 1, 2);
    const t = z1 > z2 ? Math.max(0, Math.min(1, z1 / (z1 - z2))) : 0.5;
    slide = (threaded + t - middle) * step - slid;
    plan();
    for (let i = 0; i < count; i++) {
      freeSpot(i);
      for (let c = 0; c < 3; c++) offset[i * 3 + c] = p[i * 3 + c] - spot[c];
    }
    freeing = 1e-6;
    mess = 0;
  }
  function glide(h: number) {
    freeing += h;
    const keep = Math.exp(-10 * Math.min(1, freeing / 0.2) * h);
    slide *= keep;
    plan();
    // The ends of a hanging chain are fixed. A loop has none.
    const last = hanging ? count - 1 : count;
    for (let i = hanging ? 1 : 0; i < last; i++) {
      freeSpot(i);
      for (let c = 0; c < 3; c++) p[i * 3 + c] = spot[c] + (offset[i * 3 + c] *= keep);
    }
  }
  /** Back to a chain that collides, once it is in place and the badge upright. */
  function freed() {
    let far = hanging ? Math.abs(slide) : 0;
    for (let k = 3; k + 3 < offset.length; k++) far = Math.max(far, Math.abs(offset[k]));
    if (far > 0.35) return;
    if (!hanging) {
      threaded = middle - 1;
      if (follow()) freeing = 0;
      return;
    }
    if (R[4] < 0.85 || R[8] < 0.75) return;
    if (spans[0] + spans[1] > 2 * straight + bead * 0.5) return;
    threaded = Math.max(0, Math.min(count - 2, Math.round(middle - 0.5 + slid / step)));
    if (follow()) freeing = 0;
  }
  const between = (i: number, a: Vec3, b: Vec3) => {
    const k = i * 3;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const wx = p[k] - a[0],
      wy = p[k + 1] - a[1],
      wz = p[k + 2] - a[2];
    const t = Math.max(
      0,
      Math.min(1, (wx * dx + wy * dy + wz * dz) / (dx * dx + dy * dy + dz * dz || 1)),
    );
    return Math.hypot(wx - dx * t, wy - dy * t, wz - dz * t);
  };
  /** 0 when both strands run free, 1 when slack, 2 when taut and tangled. */
  function tangled() {
    plan();
    const bad = spans[0] + spans[1] < straight * 1.9 ? 1 : 2;
    // The ring sits far from where it would slide to on its own.
    if (Math.abs((threaded - middle + 0.5) * step - slid) > 36) return bad;
    const limit = bead * 2 + 4;
    for (let i = 1; i + 1 < count; i++) {
      const strand = i <= threaded ? 0 : 1;
      const far = Math.min(
        between(i, exits[strand], ends[strand]),
        between(i, exits[strand], seat),
      );
      if (far > limit) return bad;
    }
    // Strands wound around each other swap sides on the way up.
    let swapped = 0;
    for (let i = 1; i < middle - 1; i++) {
      const t = (Math.abs(i - middle) * step - side) / straight;
      const j = count - 1 - i;
      let dot = 0;
      for (let c = 0; c < 3; c++) {
        const apart = (exits[0][c] - exits[1][c]) * (1 - t) + (ends[0][c] - ends[1][c]) * t;
        dot += (p[i * 3 + c] - p[j * 3 + c]) * apart;
      }
      if (dot < 0) swapped++;
    }
    return swapped > 1 ? bad : 0;
  }

  const ring: Vec3 = [tab.x - mass.x, tab.y - mass.y, 0];
  const lever: Vec3 = [0, 0, 0];
  const up: Vec3 = [0, 0, 0];
  /** Speed of the ring towards the ceiling. */
  function tension() {
    for (let c = 0; c < 3; c++) lever[c] = R[c] * ring[0] + R[3 + c] * ring[1];
    towardsCeiling(x[0] + lever[0], x[1] + lever[1], x[2] + lever[2], up);
    return (
      up[0] * (velocity[0] + omega[1] * lever[2] - omega[2] * lever[1]) +
      up[1] * (velocity[1] + omega[2] * lever[0] - omega[0] * lever[2]) +
      up[2] * (velocity[2] + omega[0] * lever[1] - omega[1] * lever[0])
    );
  }
  function brake(speed: number) {
    const impulse = -speed / badgeWeight(ring, up[0], up[1], up[2]);
    const torque = [
      lever[1] * up[2] - lever[2] * up[1],
      lever[2] * up[0] - lever[0] * up[2],
      lever[0] * up[1] - lever[1] * up[0],
    ];
    const local = [0, 1, 2].map(
      (a) =>
        (R[a * 3] * torque[0] + R[a * 3 + 1] * torque[1] + R[a * 3 + 2] * torque[2]) *
        invInertia[a] *
        impulse,
    );
    for (let c = 0; c < 3; c++) {
      velocity[c] += up[c] * impulse * invMass;
      omega[c] += R[c] * local[0] + R[3 + c] * local[1] + R[6 + c] * local[2];
    }
  }

  /** Links rub inside the shells: neighbours lose their relative motion. */
  function settleLinks(dt: number) {
    const s = Math.min(0.5, 9 * dt);
    for (let i = 1; i + 1 < count; i++)
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c;
        v[k] += ((v[k - 3] + v[k + 3]) / 2 - v[k]) * s;
      }
  }

  function carrySeams() {
    for (let i = 0; i < count; i++) {
      const k = i * 3,
        a = Math.max(0, i - 1) * 3,
        b = Math.min(count - 1, i + 1) * 3;
      let tx = p[b] - p[a],
        ty = p[b + 1] - p[a + 1],
        tz = p[b + 2] - p[a + 2];
      const t = Math.hypot(tx, ty, tz) || 1;
      tx /= t;
      ty /= t;
      tz /= t;
      let d = spin[k] * tx + spin[k + 1] * ty + spin[k + 2] * tz;
      if (Math.abs(d) > 0.999) {
        spin[k] += 0.3 * ty;
        spin[k + 1] += 0.3 * tz;
        spin[k + 2] += 0.3 * tx;
        d = spin[k] * tx + spin[k + 1] * ty + spin[k + 2] * tz;
      }
      spin[k] -= d * tx;
      spin[k + 1] -= d * ty;
      spin[k + 2] -= d * tz;
      const n = Math.hypot(spin[k], spin[k + 1], spin[k + 2]) || 1;
      spin[k] /= n;
      spin[k + 1] /= n;
      spin[k + 2] /= n;
    }
  }

  // What a frame shows: contacts tremble far below a pixel inside of it.
  const start = new Float64Array(count * 3);
  function simulate(dt: number) {
    const n = Math.max(1, Math.round(dt / substep));
    start.set(p);
    for (let i = 0; i < n; i++) advance(dt / n, (i + 1) / n);
    if (freeing) freed();
    else if (!falling()) {
      const pulled = grab && grab.index >= 0;
      if (follow()) {
        remember();
        stuck = 0;
      } else if (raising || pulled || (!hanging && ++stuck < 4)) recall();
      else {
        // Do not hang in the air at the last good place. Get the chain out.
        restore();
        stuck = 0;
        untangle();
      }
    }
    if (hanging && anchored && !raising && !grab && !freeing && anchorY >= anchorRest) {
      const state = tangled();
      mess = state ? mess + dt : 0;
      if (mess > (state === 2 ? 0.45 : 1)) untangle();
    } else mess = 0;
    settleLinks(dt);
    carrySeams();
    if (pose) pose.from = pose.to;
    let fastest = 0;
    for (let k = 0; k < p.length; k++) fastest = Math.max(fastest, Math.abs(p[k] - start[k]) / dt);
    if (hanging)
      for (let c = 0; c < 3; c++)
        fastest = Math.max(fastest, Math.abs(velocity[c]), Math.abs(omega[c]) * 40);
    quiet = fastest < 1.1 && !grab && !freeing && !mess ? quiet + dt : 0;
    // Dry friction ends what is left of a swing instead of fading it forever.
    lull = fastest < 24 && !grab && !freeing && !falling() ? lull + dt : 0;
    const keep = Math.exp(-2.5 * lull * dt);
    for (let k = 0; k < v.length; k++) v[k] *= keep;
    for (let c = 0; c < 3; c++) {
      velocity[c] *= keep;
      omega[c] *= keep;
    }
  }

  // A pull strong enough to drag the chain through the metal asked for a move
  // that does not exist. Stay at the last one that did, without speed.
  const good = {
    p: new Float64Array(count * 3),
    v: new Float64Array(count * 3),
    x: [0, 0, 0],
    velocity: [0, 0, 0],
    omega: [0, 0, 0],
    q,
    threaded,
  };
  function remember() {
    good.p.set(p);
    good.v.set(v);
    for (let c = 0; c < 3; c++) {
      good.x[c] = x[c];
      good.velocity[c] = velocity[c];
      good.omega[c] = omega[c];
    }
    good.q = q;
    good.threaded = threaded;
  }
  function restore() {
    p.set(good.p);
    v.set(good.v);
    for (let c = 0; c < 3; c++) {
      x[c] = good.x[c];
      velocity[c] = good.velocity[c];
      omega[c] = good.omega[c];
    }
    q = good.q;
    threaded = good.threaded;
    refresh();
  }
  function recall() {
    restore();
    v.fill(0);
    velocity.fill(0);
    omega.fill(0);
    if (!grab) return;
    const { index, right, down, hand } = grab;
    const at = [0, 1, 2].map((c) =>
      index >= 0
        ? p[index * 3 + c]
        : x[c] + R[c] * grab!.local[0] + R[3 + c] * grab!.local[1] + R[6 + c] * grab!.local[2],
    );
    hand[0] = at[0] * right[0] + at[1] * right[1] + at[2] * right[2];
    hand[1] = at[0] * down[0] + at[1] * down[1] + at[2] * down[2];
  }

  /** A loose badge is centered on its artwork, not on its balance point. */
  function place() {
    for (let c = 0; c < 3; c++) x[c] = R[c] * mass.x + R[3 + c] * mass.y;
  }

  function reset(orientation?: ArrayLike<number>) {
    v.fill(0);
    velocity.fill(0);
    omega.fill(0);
    grab = undefined;
    quiet = lull = trim = freeing = mess = 0;
    pose = undefined;
    anchorSpeed = 0;
    threaded = middle - 1;
    q = orientation ? quaternionFrom(orientation) : [0, 0, 0, 1];
    refresh();
    place();
    if (hanging) {
      // Straight strands from the hole to the ceiling. The rest height makes
      // up for rounding the chain to whole beads.
      anchored = true;
      anchorX = tab.x;
      lean = leanTo;
      anchorY = anchorRest = 0;
      hang();
      for (let i = 0; i < count; i++) {
        const s = i * step - ((count - 1) * step) / 2;
        const flat = Math.min(side, Math.abs(s)) * Math.sign(-s);
        const along = Math.max(0, Math.abs(s) - side);
        p[i * 3] = tab.x + along * Math.sin(lean) * Math.sign(s);
        p[i * 3 + 1] = seatY - along * Math.cos(lean);
        p[i * 3 + 2] = flat;
      }
    } else {
      // A closed loop standing over the ring, about to fall to one side.
      for (let i = 0; i < count; i++) {
        standing(i);
        p.set(spot, i * 3);
      }
    }
    previous.set(p);
    remember();
    carrySeams();
  }

  reset();

  return {
    count,
    bead,
    middle,
    hold,
    /** First of the two beads inside the coupling. */
    clasp,
    /** Bead centers and seam directions, three numbers each. */
    p,
    v,
    spin,
    center: x,
    rotation: R,
    reset,
    step: simulate,
    setGravity(value: number) {
      gravity = value;
      quiet = 0;
    },
    /** Open or close the two strands while they hang. */
    setSpread(value: number) {
      const next = leanOf(value);
      if (next === leanTo) return;
      leanTo = next;
      quiet = lull = 0;
    },
    get resting() {
      return quiet > 0.45 && lean === leanTo;
    },
    /** Lift everything out of the frame, with some slack, ready to fall in. */
    raise(height: number) {
      if (!hanging) return;
      reset();
      const lift = Math.min(options.drop * 0.42, 52);
      const side = Math.random() < 0.5 ? -1 : 1;
      const start = [...x];
      // Steps shorter than the wall of the ring, or it would jump over the chain.
      const frames = 160;
      raising = true;
      for (let f = 1; f <= frames; f++) {
        const t = f / frames;
        const s = t * t * (3 - 2 * t);
        const yaw = side * 1.05 * s,
          roll = -side * 0.2 * s;
        q = [
          Math.sin(yaw / 2) * Math.sin(roll / 2),
          Math.sin(yaw / 2) * Math.cos(roll / 2),
          Math.cos(yaw / 2) * Math.sin(roll / 2),
          Math.cos(yaw / 2) * Math.cos(roll / 2),
        ];
        refresh();
        x[0] = start[0] + side * 17 * s;
        x[1] = start[1] - lift * s;
        x[2] = start[2] + 5 * s;
        velocity.fill(0);
        omega.fill(0);
        simulate(1 / 240);
      }
      raising = false;
      for (let i = 0; i < count; i++) p[i * 3 + 1] -= height;
      x[1] -= height;
      anchorY -= height;
      remember();
      // It has been falling for a moment when it reaches the frame.
      const speed = Math.sqrt(2 * gravity * 55);
      v.fill(0);
      for (let i = 0; i < count; i++) v[i * 3 + 1] = speed;
      velocity[0] = velocity[2] = 0;
      velocity[1] = anchorSpeed = speed;
      omega.fill(0);
      quiet = 0;
    },
    /** Let go of the ceiling. */
    release() {
      anchored = false;
      quiet = freeing = mess = 0;
    },
    get falling() {
      return falling();
    },
    /** Turn a badge that is being held. The chain feels it as a moving solid. */
    turnTo(orientation: ArrayLike<number>) {
      if (hanging) return;
      let to = quaternionFrom(orientation);
      const from = pose?.from ?? q;
      if (from.reduce((s, value, c) => s + value * to[c], 0) < 0) to = to.map((value) => -value);
      pose = { from, to };
      quiet = 0;
    },
    /**
     * Hold a bead (index >= 0) or a point of the badge. `right` and `down` are
     * the screen axes in world space, `target` the pointer along them.
     */
    grab(index: number, world: Vec3, right: Vec3, down: Vec3, target: [number, number]) {
      const d = [world[0] - x[0], world[1] - x[1], world[2] - x[2]];
      const local: Vec3 = [
        R[0] * d[0] + R[1] * d[1] + R[2] * d[2],
        R[3] * d[0] + R[4] * d[1] + R[5] * d[2],
        R[6] * d[0] + R[7] * d[1] + R[8] * d[2],
      ];
      grab = { index, local, right, down, target, hand: [...target] };
      quiet = 0;
    },
    drag(target: [number, number]) {
      if (grab) grab.target = target;
    },
    letGo() {
      grab = undefined;
    },
  };
}
