export const soapBubbleSpectralSamples = 16;
/** Thickest film in the lookup table, in nanometres. */
export const soapBubbleFilmMax = 3000;
/** Lookup table size: thickness samples by incidence samples. */
export const soapBubbleFilmSize = [768, 48] as const;

// CIE 1931 2° colour matching functions, multi-lobe fit by Wyman, Sloan and
// Shirley (2013).
function cie(lambda: number) {
  const lobe = (center: number, below: number, above: number) => {
    const t = (lambda - center) * (lambda < center ? below : above);
    return Math.exp(-0.5 * t * t);
  };
  return [
    0.362 * lobe(442, 0.0624, 0.0374) +
      1.056 * lobe(599.8, 0.0264, 0.0323) -
      0.065 * lobe(501.1, 0.049, 0.0382),
    0.821 * lobe(568.8, 0.0213, 0.0247) + 0.286 * lobe(530.9, 0.0613, 0.0322),
    1.217 * lobe(437, 0.0845, 0.0278) + 0.681 * lobe(459, 0.0385, 0.0725),
  ];
}

// Per-sample weights that turn a reflectance spectrum into linear sRGB. Each
// channel is normalised so a flat spectrum stays neutral under the light.
function spectralWeights() {
  const count = soapBubbleSpectralSamples;
  const start = 385;
  const end = 715;
  const step = (end - start) / count;
  const lambda = new Float32Array(count);
  const bandwidth = new Float32Array(count);
  const weights = new Float32Array(count * 3);
  const sum = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const l = start + (i + 0.5) * step;
    const [x, y, z] = cie(l);
    const rgb = [
      3.2406 * x - 1.5372 * y - 0.4986 * z,
      -0.9689 * x + 1.8758 * y + 0.0415 * z,
      0.0557 * x - 0.204 * y + 1.057 * z,
    ];
    lambda[i] = l;
    bandwidth[i] = step / l;
    for (let c = 0; c < 3; c++) {
      weights[i * 3 + c] = rgb[c];
      sum[c] += rgb[c];
    }
  }
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) weights[i * 3 + c] /= sum[c];
  return { lambda, bandwidth, weights };
}

const WATER = 1.333;

// Two-beam Airy reflectance of a symmetric air–water–air film for one
// polarisation; c is the bandwidth-averaged cosine of the phase difference.
const airy = (r2: number, c: number) => (2 * r2 * (1 - c)) / (1 + r2 * r2 - 2 * r2 * c);

/**
 * Interference reflectance of the film in linear sRGB over thickness and the
 * cosine of incidence: 16 wavelengths and both polarisations per entry,
 * averaged over each wavelength band so thick films wash out to white.
 */
export function soapBubbleFilmTable() {
  const { lambda, bandwidth, weights } = spectralWeights();
  const [columns, rows] = soapBubbleFilmSize;
  const count = lambda.length;
  const table = new Float32Array(columns * rows * 4);
  const sums = new Float64Array(columns * 3);
  for (let row = 0; row < rows; row++) {
    const cosI = Math.max(1e-4, row / (rows - 1));
    const sin2 = 1 - cosI * cosI;
    const cosT = Math.sqrt(Math.max(0, 1 - sin2 / (WATER * WATER)));
    const rs = (cosI - WATER * cosT) / (cosI + WATER * cosT);
    const rp = (WATER * cosI - cosT) / (WATER * cosI + cosT);
    const rs2 = rs * rs;
    const rp2 = rp * rp;
    // Optical path difference between the two reflected beams per column, in nm.
    const pathStep = (4 * Math.PI * WATER * soapBubbleFilmMax * cosT) / (columns - 1);
    sums.fill(0);
    // Phase and band spread grow linearly with thickness, so along a row each
    // wavelength's cosine and sine are stepped by a rotation instead of being
    // evaluated: two trigonometric pairs per wavelength and row, not per entry.
    for (let i = 0; i < count; i++) {
      const phase = pathStep / lambda[i];
      const spreadStep = 0.5 * phase * bandwidth[i];
      const stepCos = Math.cos(phase);
      const stepSin = Math.sin(phase);
      const spreadStepCos = Math.cos(spreadStep);
      const spreadStepSin = Math.sin(spreadStep);
      const red = weights[i * 3];
      const green = weights[i * 3 + 1];
      const blue = weights[i * 3 + 2];
      let phaseCos = 1;
      let phaseSin = 0;
      let spreadCos = 1;
      let spreadSin = 0;
      for (let column = 0; column < columns; column++) {
        const spread = column * spreadStep;
        const sinc = spread < 1e-3 ? 1 : spreadSin / spread;
        const c = phaseCos * sinc;
        const reflectance = 0.5 * (airy(rs2, c) + airy(rp2, c));
        sums[column * 3] += reflectance * red;
        sums[column * 3 + 1] += reflectance * green;
        sums[column * 3 + 2] += reflectance * blue;
        // On to the next column.
        const lastPhase = phaseCos;
        phaseCos = lastPhase * stepCos - phaseSin * stepSin;
        phaseSin = phaseSin * stepCos + lastPhase * stepSin;
        const lastSpread = spreadCos;
        spreadCos = lastSpread * spreadStepCos - spreadSin * spreadStepSin;
        spreadSin = spreadSin * spreadStepCos + lastSpread * spreadStepSin;
      }
    }
    let index = row * columns * 4;
    for (let at = 0; at < sums.length; at += 3) {
      table[index++] = Math.max(0, sums[at]);
      table[index++] = Math.max(0, sums[at + 1]);
      table[index++] = Math.max(0, sums[at + 2]);
      table[index++] = 1;
    }
  }
  return table;
}
