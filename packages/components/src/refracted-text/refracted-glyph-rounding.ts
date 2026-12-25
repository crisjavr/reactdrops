/** Start and end columns of each run of solid pixels on a row, end excluded. */
type Runs = number[];

/** An ellipse, in squared radii per squared pixel, and the columns it can fill. */
type Brush = { scaleX: number; scaleY: number; left: number; right: number };

function solidRuns(pixels: Uint8ClampedArray, width: number, y: number): Runs {
  const runs: Runs = [];
  let inside = false;
  let alpha = y * width * 4 + 3;
  for (let x = 0; x < width; x++, alpha += 4) {
    const solid = pixels[alpha] >= 128;
    if (solid === inside) continue;
    runs.push(x);
    inside = solid;
  }
  if (inside) runs.push(width);
  return runs;
}

function invertRuns(runs: Runs, { left, right }: Brush): Runs {
  const inverse = [left, ...runs, right];
  if (inverse[1] === left) inverse.splice(0, 2);
  if (inverse[inverse.length - 2] === right) inverse.length -= 2;
  return inverse;
}

// Join the runs that begin and end at these per-column changes, and clear them.
function mergeRuns(changes: Int32Array, { left, right }: Brush): Runs {
  const runs: Runs = [];
  let open = 0;
  for (let x = left; x <= right; x++) {
    const change = changes[x];
    if (change === 0) continue;
    changes[x] = 0;
    if (open === 0) runs.push(x);
    open += change;
    if (open === 0) runs.push(x);
  }
  return runs;
}

// Cover every pixel within an exact brush radius of these runs. Following the
// outline avoids measuring distances across the whole glyph for each step.
function growRuns(rows: Runs[], radius: number, brush: Brush): Runs[] {
  const { scaleX, scaleY, left, right } = brush;
  const threshold = radius * radius;
  const widest = Math.floor(radius / Math.sqrt(scaleX)) + 1;
  const reach: number[] = [];
  for (let dy = 0; scaleY * dy ** 2 <= threshold; dy++) {
    let dx = widest;
    while (scaleX * dx ** 2 + scaleY * dy ** 2 > threshold) dx--;
    reach.push(dx);
  }
  const changes = new Int32Array(right + 1);
  const grown: Runs[] = [];
  for (let y = 0; y < rows.length; y++) {
    const last = Math.min(rows.length - 1, y + reach.length - 1);
    for (let row = Math.max(0, y - reach.length + 1); row <= last; row++) {
      const runs = rows[row];
      const dx = reach[Math.abs(row - y)];
      for (let i = 0; i < runs.length; i += 2) {
        changes[Math.max(left, runs[i] - dx)]++;
        changes[Math.min(right, runs[i + 1] + dx)]--;
      }
    }
    grown.push(mergeRuns(changes, brush));
  }
  return grown;
}

/** Exact distance to the nearest run, in brush radii, up to `reach` rows away. */
function distanceToRuns(rows: Runs[], x: number, y: number, reach: number, brush: Brush) {
  let nearest = Infinity;
  const last = Math.min(rows.length - 1, y + reach);
  for (let row = Math.max(0, y - reach); row <= last; row++) {
    const runs = rows[row];
    const offset = brush.scaleY * (row - y) ** 2;
    for (let i = 0; i < runs.length; i += 2) {
      const gap = Math.max(0, runs[i] - x, x - runs[i + 1] + 1);
      nearest = Math.min(nearest, brush.scaleX * gap ** 2 + offset);
    }
  }
  return Math.sqrt(nearest);
}

// Round the glyph silhouette before generating its refraction and light masks.
// An elliptical brush follows the font's own scale, including flattened text.
export function roundGlyphCorners(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  radiusX: number,
  radiusY: number,
) {
  if (!Number.isFinite(radiusX) || !Number.isFinite(radiusY) || Math.min(radiusX, radiusY) <= 0.5)
    return;
  const original: Runs[] = [];
  let originalArea = 0;
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    const runs = solidRuns(pixels, width, y);
    original.push(runs);
    if (!runs.length) continue;
    for (let i = 0; i < runs.length; i += 2) originalArea += runs[i + 1] - runs[i];
    left = Math.min(left, runs[0]);
    right = Math.max(right, runs[runs.length - 1]);
    top = Math.min(top, y);
    bottom = y + 1;
  }
  if (!originalArea) return;
  // Keep small punctuation and narrow stems from disappearing at high values.
  const limit = Math.min(1, (right - left) / (radiusX * 4), (bottom - top) / (radiusY * 4));
  radiusX *= limit;
  radiusY *= limit;
  left = Math.max(0, left - Math.ceil(radiusX) - 2);
  right = Math.min(width, right + Math.ceil(radiusX) + 2);
  top = Math.max(0, top - Math.ceil(radiusY) - 2);
  bottom = Math.min(height, bottom + Math.ceil(radiusY) + 2);
  const brush: Brush = {
    scaleX: 1 / (radiusX * radiusX),
    scaleY: 1 / (radiusY * radiusY),
    left,
    right,
  };

  // A smaller inward radius keeps letter apertures open. Opening rounds the
  // outer corners without adding a stroke or moving the straight edges.
  const closed = growRuns(original.slice(top, bottom), 0.35, brush);
  const outside = growRuns(
    closed.map((runs) => invertRuns(runs, brush)),
    0.35,
    brush,
  );
  const ink = growRuns(outside, 1, brush).map((runs) => invertRuns(runs, brush));

  // Coverage only varies along the antialiased rim. It is saturated on both
  // sides, so just the rim needs its real distance to the remaining ink.
  const antialiasScale = Math.min(radiusX, radiusY);
  const coverageAt = (distance: number) =>
    Math.round(Math.max(0, Math.min(1, 0.5 + (1 - distance) * antialiasScale)) * 255);
  const rim = 0.5 / antialiasScale;
  const solid = growRuns(ink, Math.max(0, 1 - rim), brush);
  const touched = growRuns(ink, 1 + rim, brush);
  const solidCoverage = coverageAt(0);
  const reach = Math.ceil((1 + rim) * radiusY);
  const cropWidth = right - left;
  const coverage = new Uint8Array(cropWidth * ink.length);
  let roundedArea = 0;
  for (let y = 0; y < ink.length; y++) {
    const row = y * cropWidth - left;
    const covered = touched[y];
    let next = 0;
    for (let run = 0; run < covered.length; run += 2) {
      for (let x = covered[run]; x < covered[run + 1]; x++) {
        if (x === solid[y][next]) {
          const end = solid[y][next + 1];
          coverage.fill(solidCoverage, row + x, row + end);
          roundedArea += end - x;
          next += 2;
          x = end - 1;
          continue;
        }
        const value = coverageAt(distanceToRuns(ink, x, y, reach, brush));
        coverage[row + x] = value;
        if (value >= 128) roundedArea++;
      }
    }
  }
  // Preserve delicate glyphs if the requested radius would erase their stems.
  if (roundedArea < originalArea * 0.65) return;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      pixels[(y * width + x) * 4 + 3] = coverage[(y - top) * cropWidth + x - left];
    }
  }
}
