import {
  clamp,
  dividerRadius,
  metals,
  rimOverlap,
  type PreparedLogo,
} from '../enamel-badge/enamel-material';
import type { BallChainBadgeSettings } from './ball-chain-badge';
import type { Chain, Mat3 } from './chain-physics';
import type { Plate } from './chain-plate';
import {
  badgeFragment,
  badgeShadowFragment,
  beadFragment,
  beadReach,
  beadShadowFragment,
  beadVertex,
  compositeFragment,
  emptyDepth,
  environment,
  fullscreen,
  maxContacts,
} from './chain-shaders';

export interface Scene {
  chain: Chain;
  plate: Plate;
  /** World to camera. */
  view: Mat3;
  /** Artwork texels per canvas pixel, and the world origin on the canvas. */
  frame: { pixel: number; x: number; y: number };
}

export const multiply = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const out = new Float64Array(9);
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 3; r++)
      out[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return out;
};

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'Shader linking failed');
  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    uniform(name: string) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name)!;
    },
  };
}

const lightMaps = ['enamelMap', 'polishMap', 'satinMap'] as const;

function bakeReflections(gl: WebGL2RenderingContext) {
  const { program, uniform } = compile(gl, fullscreen, environment);
  gl.useProgram(program);
  const target = gl.createFramebuffer();
  const size = 256;
  gl.uniform1f(uniform('resolution'), size);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.viewport(0, 0, size, size);
  lightMaps.forEach((_, i) => {
    gl.activeTexture(gl.TEXTURE2 + i);
    const cube = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(uniform('material'), i);
    for (let side = 0; side < 6; side++) {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + side,
        cube,
        0,
      );
      gl.uniform1i(uniform('face'), side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target);
  gl.deleteProgram(program);
}

function createStudio() {
  const target = document.createElement('canvas');
  const gl = target.getContext('webgl2', {
    antialias: false,
    depth: false,
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!gl) return;
  bakeReflections(gl);
  const badge = compile(gl, fullscreen, badgeFragment);
  const bead = compile(gl, beadVertex, beadFragment);
  const beadShadow = compile(gl, beadVertex, beadShadowFragment);
  const badgeShadow = compile(gl, fullscreen, badgeShadowFragment);
  const composite = compile(gl, fullscreen, compositeFragment);
  for (const { program, uniform } of [badge, bead, beadShadow, badgeShadow, composite]) {
    gl.useProgram(program);
    gl.uniform1i(uniform('artwork'), 0);
    gl.uniform1i(uniform('contours'), 1);
    lightMaps.forEach((name, i) => gl.uniform1i(uniform(name), 2 + i));
    gl.uniform1i(uniform('badgeColor'), 5);
    gl.uniform1i(uniform('badgeDepth'), 6);
  }
  const plain = gl.createVertexArray();
  const instanced = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(instanced);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  const framebuffer = gl.createFramebuffer();
  const color = gl.createTexture(),
    depth = gl.createTexture();
  let width = 0,
    height = 0;
  // The badge goes to its own layer first: beads need its depth to know which
  // side of the metal they are on.
  function layer(w: number, h: number) {
    if (w > width || h > height) {
      width = Math.max(width, w);
      height = Math.max(height, h);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer);
      [color, depth].forEach((texture, i) => {
        gl!.activeTexture(gl!.TEXTURE5 + i);
        gl!.bindTexture(gl!.TEXTURE_2D, texture);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.NEAREST);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.NEAREST);
        if (i)
          gl!.texImage2D(
            gl!.TEXTURE_2D,
            0,
            gl!.R32I,
            width,
            height,
            0,
            gl!.RED_INTEGER,
            gl!.INT,
            null,
          );
        else
          gl!.texImage2D(
            gl!.TEXTURE_2D,
            0,
            gl!.RGBA8,
            width,
            height,
            0,
            gl!.RGBA,
            gl!.UNSIGNED_BYTE,
            null,
          );
        gl!.framebufferTexture2D(
          gl!.FRAMEBUFFER,
          gl!.COLOR_ATTACHMENT0 + i,
          gl!.TEXTURE_2D,
          texture,
          0,
        );
      });
      gl!.drawBuffers([gl!.COLOR_ATTACHMENT0, gl!.COLOR_ATTACHMENT1]);
    }
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer);
  }
  return {
    gl,
    target,
    badge,
    bead,
    beadShadow,
    badgeShadow,
    composite,
    plain,
    instanced,
    buffer,
    layer,
  };
}

export type SceneTile = {
  canvas: HTMLCanvasElement;
  paint: (x: number, y: number) => void;
};

// Keep all draws ahead of the first WebGL → 2D copy. Interleaving those
// operations forces the browser to synchronize the GPU once per badge.
export function drawTiles(tiles: SceneTile[]) {
  if (!studio || !tiles.length) return;
  const { target } = studio;
  let width = 0,
    height = 0;
  for (const { canvas } of tiles) {
    width = Math.max(width, canvas.width);
    height = Math.max(height, canvas.height);
  }
  const columns = Math.min(
    Math.ceil(Math.sqrt(tiles.length)),
    Math.max(1, Math.floor(4096 / width)),
  );
  const rows = Math.min(Math.ceil(tiles.length / columns), Math.max(1, Math.floor(4096 / height)));
  if (target.width !== width * columns) target.width = width * columns;
  if (target.height !== height * rows) target.height = height * rows;
  const capacity = columns * rows;
  for (let first = 0; first < tiles.length; first += capacity) {
    const count = Math.min(capacity, tiles.length - first);
    for (let i = 0; i < count; i++)
      tiles[first + i].paint((i % columns) * width, Math.floor(i / columns) * height);
    for (let i = 0; i < count; i++) {
      const { canvas } = tiles[first + i];
      const ctx = canvas.getContext('2d')!;
      const { width: w, height: h } = canvas;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(
        target,
        (i % columns) * width,
        Math.floor(i / columns) * height,
        w,
        h,
        0,
        0,
        w,
        h,
      );
    }
  }
}

function uploadTextures(
  gl: WebGL2RenderingContext,
  { width, height, margin, colors, outline, wires }: PreparedLogo,
) {
  // The contour field needs working space for extrusion and padding. Artwork
  // only needs one transparent texel beyond the ink for bilinear sampling.
  const trim = margin - 1;
  const artWidth = width - trim * 2,
    artHeight = height - trim * 2;
  const textures = [gl.createTexture(), gl.createTexture()];
  textures.forEach((texture, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (i === 0) {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        artWidth,
        artHeight,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        colors,
        trim * (width + 1) * 4,
      );
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    } else if (!wires)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, outline);
    else {
      const distances = new Float32Array(outline.length * 2);
      for (let j = 0; j < outline.length; j++) {
        distances[2 * j] = outline[j];
        distances[2 * j + 1] = wires[j];
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.FLOAT, distances);
    }
  });
  return textures;
}

const apply = (m: ArrayLike<number>, x: number, y: number, z: number) => [
  m[0] * x + m[3] * y + m[6] * z,
  m[1] * x + m[4] * y + m[7] * z,
  m[2] * x + m[5] * y + m[8] * z,
];

/** A bead close to the badge: where it is on screen, and in the badge's axes. */
interface Contact {
  x: number;
  y: number;
  bead: [number, number, number, number];
}

type Region = readonly [column: number, row: number, width: number, height: number];

// Split the badge into regions that only know the beads that can touch them.
// Every bead counts, however many there are, and no pixel pays for all of them.
// `locate` turns canvas pixels, y up, into the position on screen of a contact.
function regions(
  [left, low, width, height]: Region,
  contacts: Contact[],
  reach: number,
  pixel: number,
  locate: (column: number, row: number) => [number, number],
) {
  // Few enough draws for the CPU, few enough beads in each for the GPU.
  const cell = Math.max(Math.ceil((2.5 * reach) / pixel), Math.ceil(Math.max(width, height) / 5));
  const parts: { area: Region; beads: number[] }[] = [];
  for (let row = low; row < low + height; row += cell) {
    const h = Math.min(cell, low + height - row);
    let empty: { area: Region; beads: number[] } | undefined;
    for (let column = left; column < left + width; column += cell) {
      const w = Math.min(cell, left + width - column);
      const [x, y] = locate(column + w / 2, row + h / 2);
      const close: { contact: Contact; distance: number }[] = [];
      for (const contact of contacts) {
        const dx = Math.max(0, Math.abs(contact.x - x) - (w / 2 + 2) * pixel),
          dy = Math.max(0, Math.abs(contact.y - y) - (h / 2 + 2) * pixel);
        const distance = Math.hypot(dx, dy);
        if (distance < reach) close.push({ contact, distance });
      }
      if (close.length > maxContacts) {
        close.sort((a, b) => a.distance - b.distance);
        close.length = maxContacts;
      }
      if (empty && !close.length) {
        empty.area = [empty.area[0], row, empty.area[2] + w, h];
        continue;
      }
      const part = {
        area: [column, row, w, h] as const,
        beads: close.flatMap(({ contact }) => contact.bead),
      };
      parts.push(part);
      empty = close.length ? undefined : part;
    }
  }
  return parts;
}

// One instance per bead, link and coupling, in camera space and artwork texels,
// sorted from back to front.
function arrange({ chain, plate, view }: Scene, unit: number, badge: Mat3, depth: number) {
  const { count, p, spin, clasp } = chain;
  const radius = chain.bead * unit;
  const points = Array.from({ length: count }, (_, i) =>
    apply(view, p[i * 3] * unit, p[i * 3 + 1] * unit, p[i * 3 + 2] * unit),
  );
  const items: { z: number; data: number[] }[] = [];
  const closed = chain.hold === 'badge';
  const at = (i: number) => (closed ? points[(i + count) % count] : points[i]);
  const from = (a?: number[], b?: number[]) =>
    a && b ? [b[0] - a[0], b[1] - a[1], b[2] - a[2]] : [0, 0, 0];
  const [cx, cy] = [
    (plate.bounds[0] + plate.bounds[2]) / 2,
    (plate.bounds[1] + plate.bounds[3]) / 2,
  ];
  const halfX = plate.bounds[2] - cx,
    halfY = plate.bounds[3] - cy;
  const contacts: Contact[] = [];
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    // Position in the badge's own axes, to find the beads that touch it.
    const [dx, dy, dz] = [0, 1, 2].map((c) => p[k + c] - chain.center[c]);
    const R = chain.rotation;
    const lx = R[0] * dx + R[1] * dy + R[2] * dz + plate.mass.x,
      ly = R[3] * dx + R[4] * dy + R[5] * dz + plate.mass.y,
      lz = R[6] * dx + R[7] * dy + R[8] * dz;
    // Bead radii between the bead and a box around the badge.
    const gap =
      Math.max(Math.abs(lx - cx) - halfX, Math.abs(ly - cy) - halfY, Math.abs(lz) - depth) /
      chain.bead;
    if (gap < beadReach)
      contacts.push({
        x: points[i][0],
        y: points[i][1],
        bead: [lx * unit, ly * unit, lz * unit, radius],
      });
    if (i === clasp || i === clasp + 1) continue;
    items.push({
      z: points[i][2],
      data: [
        ...points[i],
        radius,
        ...from(points[i], at(i - 1)),
        0,
        ...from(points[i], at(i + 1)),
        (i * 0.61803) % 1,
        ...apply(view, spin[k], spin[k + 1], spin[k + 2]),
        clamp(2 - gap / 3),
      ],
    });
  }
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const a = points[i],
      b = points[(i + 1) % count];
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const half = from(middle, b);
    const reach = Math.hypot(...half);
    if (i !== clasp) {
      items.push({
        // Under the beads at both ends unless the link clearly rises above
        // one. In a flat chain they tie, and the order changed at random.
        z: middle[2] - radius * 0.25,
        data: [
          ...middle,
          radius * 0.31,
          ...half,
          1,
          reach - radius * 0.9,
          radius * 0.985,
          ...[0, 0, 1, 0, 0, 0],
        ],
      });
      continue;
    }
    const axis = half.map((v) => v / reach);
    let slot = apply(view, spin[i * 3], spin[i * 3 + 1], spin[i * 3 + 2]);
    const along = slot[0] * axis[0] + slot[1] * axis[1] + slot[2] * axis[2];
    slot = slot.map((v, c) => v - along * axis[c]);
    const n = Math.hypot(...slot) || 1;
    items.push({
      z: middle[2],
      data: [
        ...middle,
        radius * 1.3,
        ...axis.map((v) => v * (reach + radius * 0.2)),
        2,
        reach,
        0,
        0,
        0,
        ...slot.map((v) => v / n),
        0,
      ],
    });
  }
  items.sort((a, b) => a.z - b.z);
  // World position of the artwork's center.
  const origin = apply(badge, -plate.mass.x * unit, -plate.mass.y * unit, 0);
  const center = apply(view, ...(chain.center.map((v) => v * unit) as [number, number, number]));
  return {
    instances: new Float32Array(items.flatMap(({ data }) => data)),
    total: items.length,
    contacts,
    origin: origin.map((v, c) => v + center[c]),
  };
}

let studio: ReturnType<typeof createStudio>;
export function uploadBadge(logo: PreparedLogo) {
  if (!studio || studio.gl.isContextLost()) studio = createStudio();
  if (!studio) return;
  const current = studio;
  const { gl, target, badge, bead, beadShadow, badgeShadow, composite } = current;
  const { width, height, unit, halo } = logo;
  const divider = logo.wires ? dividerRadius(unit) : 0;
  const textures = uploadTextures(gl, logo);

  function paint(
    canvas: HTMLCanvasElement,
    s: BallChainBadgeSettings,
    scene: Scene,
    settle: boolean,
    x: number,
    y: number,
  ) {
    const { plate, view, frame } = scene;
    const { pixel } = frame;
    const rim = unit * clamp(s.rim, 4, 0.4),
      pad = unit * clamp(s.padding, 14);
    const depth = Math.max(0.8, clamp(s.depth, 12)) * unit;
    const rotation = multiply(view, scene.chain.rotation);
    const { instances, total, contacts, origin } = arrange(scene, unit, rotation, depth / unit / 2);
    const [left, top, right, bottom] = plate.bounds.map((v) => v * unit);
    const box = [(left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2];
    const w = canvas.width,
      h = canvas.height;
    const low = target.height - y - h;

    // Pixels covered by the badge or, along a light direction, by its shadow
    // on the wall (y up from the canvas' corner).
    const area = (grow: number, light?: readonly number[]) => {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (let corner = 0; corner < 8; corner++) {
        const [cx, cy, cz] = apply(
          rotation,
          corner & 1 ? left : right,
          corner & 2 ? top : bottom,
          corner & 4 ? depth / 2 : -depth / 2,
        );
        const height = light ? origin[2] + cz + light[2] * 2 : 0;
        const px = origin[0] + cx + (light ? light[0] * height : 0),
          py = origin[1] + cy + (light ? light[1] * height : 0);
        x0 = Math.min(x0, px - grow);
        x1 = Math.max(x1, px + grow);
        y0 = Math.min(y0, py - grow);
        y1 = Math.max(y1, py + grow);
      }
      const column = clamp(Math.floor(frame.x + x0 / pixel) - 2, w),
        row = clamp(Math.floor(h - frame.y - y1 / pixel) - 2, h);
      return [
        column,
        row,
        clamp(Math.ceil(frame.x + x1 / pixel) + 2, w) - column,
        clamp(Math.ceil(h - frame.y - y0 / pixel) + 2, h) - row,
      ] as const;
    };

    textures.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    const alloy = metals[s.finish];
    const chainAlloy = metals[s.chain === 'match' ? s.finish : s.chain];
    const rgb = parseInt(s.backing.slice(1), 16);
    const original = s.variant === 'original';
    function shapeUniforms({ program, uniform }: typeof badge) {
      gl.useProgram(program);
      gl.uniformMatrix3fv(uniform('rotation'), false, rotation);
      gl.uniform3fv(uniform('origin'), origin);
      gl.uniform4fv(uniform('box'), box);
      const { tab, bridges } = plate;
      gl.uniform4f(uniform('tab'), tab.x * unit, tab.y * unit, tab.hole * unit, tab.radius * unit);
      gl.uniform1i(uniform('bridgeCount'), bridges.length / 4);
      if (bridges.length)
        gl.uniform4fv(
          uniform('bridges'),
          bridges.map((v) => v * unit),
        );
      gl.uniform1f(uniform('bridgeRadius'), plate.bridgeRadius * unit);
      gl.uniform2f(uniform('size'), width, height);
      gl.uniform3fv(uniform('alloy'), alloy);
      gl.uniform3fv(uniform('chainAlloy'), chainAlloy);
      gl.uniform3f(
        uniform('base'),
        ((rgb >> 16) & 255) / 255,
        ((rgb >> 8) & 255) / 255,
        (rgb & 255) / 255,
      );
      gl.uniform1f(uniform('unit'), unit);
      gl.uniform1f(uniform('pixel'), pixel);
      gl.uniform1f(uniform('pad'), pad);
      gl.uniform1f(uniform('rim'), rim);
      gl.uniform1f(uniform('depth'), depth);
    }

    // 1. Badge, with its depth.
    current.layer(w, h);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, w, h);
    gl.scissor(0, 0, w, h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferiv(gl.COLOR, 1, [emptyDepth, 0, 0, 0]);
    const body = area(0);
    const visible = body[2] > 0 && body[3] > 0;
    gl.bindVertexArray(current.plain);
    if (visible) {
      shapeUniforms(badge);
      const { uniform } = badge;
      gl.uniform2f(uniform('tileCenter'), frame.x, h - frame.y);
      gl.uniform1f(uniform('gloss'), clamp(s.gloss));
      gl.uniform1f(uniform('divider'), s.seams && !original ? divider : 0);
      gl.uniform1f(uniform('overlap'), original && pad === 0 ? rimOverlap + halo : 0);
      gl.uniform1f(uniform('halo'), halo);
      gl.uniform1i(uniform('original'), Number(original));
      gl.uniform1i(uniform('settle'), Number(settle));
      const parts = regions(
        body,
        contacts,
        beadReach * scene.chain.bead * unit,
        pixel,
        (column, row) => [(column - frame.x) * pixel, (h - frame.y - row) * pixel],
      );
      for (const { area, beads } of parts) {
        gl.uniform1i(uniform('beadCount'), beads.length / 4);
        if (beads.length) gl.uniform4fv(uniform('beads'), beads);
        gl.scissor(...area);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    // 2. Everything together, from the wall to the viewer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(x, low, w, h);
    gl.scissor(x, low, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, current.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW);
    // Artwork texels to clip space. The frame says where the world origin is.
    const toClip = [
      2 / (pixel * w),
      -2 / (pixel * h),
      (2 * frame.x) / w - 1,
      1 - (2 * frame.y) / h,
    ] as const;
    if (s.shadow) {
      const blur = 9 * unit;
      const shade = [0.42, 0.72, blur] as const;
      if (visible) {
        shapeUniforms(badgeShadow);
        const { uniform } = badgeShadow;
        gl.uniform2f(uniform('tileCenter'), x + frame.x, low + h - frame.y);
        gl.uniform3f(uniform('shadow'), ...shade);
        gl.uniform1f(uniform('strength'), 0.21);
        const soft = area(blur * 1.6, shade);
        gl.scissor(x + soft[0], low + soft[1], soft[2], soft[3]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.scissor(x, low, w, h);
      }
      const { program, uniform } = beadShadow;
      gl.useProgram(program);
      gl.bindVertexArray(current.instanced);
      gl.uniform4f(uniform('toClip'), ...toClip);
      gl.uniform1f(uniform('pixel'), pixel);
      gl.uniform3f(uniform('shadow'), ...shade);
      gl.uniform1f(uniform('strength'), 0.21);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    }
    shapeUniforms(bead);
    gl.uniform4f(bead.uniform('toClip'), ...toClip);
    gl.uniform3f(bead.uniform('shadow'), 0, 0, 0);
    gl.uniform2i(bead.uniform('tile'), x, low);
    gl.uniform1i(bead.uniform('samples'), settle ? 16 : 8);
    gl.uniform1i(bead.uniform('inFront'), 0);
    gl.bindVertexArray(current.instanced);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    if (visible) {
      gl.useProgram(composite.program);
      gl.uniform2i(composite.uniform('tile'), x, low);
      gl.bindVertexArray(current.plain);
      gl.scissor(x + body[0], low + body[1], body[2], body[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.scissor(x, low, w, h);
    }
    gl.useProgram(bead.program);
    gl.uniform1i(bead.uniform('inFront'), 1);
    gl.bindVertexArray(current.instanced);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
  }
  return {
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture));
    },
    draw(
      canvas: HTMLCanvasElement,
      s: BallChainBadgeSettings,
      scene: Scene,
      settle: boolean,
      batch?: SceneTile[],
    ) {
      if (gl.isContextLost()) return false;
      const tile: SceneTile = { canvas, paint: (x, y) => paint(canvas, s, scene, settle, x, y) };
      if (batch) batch.push(tile);
      else drawTiles([tile]);
      return true;
    },
  };
}
