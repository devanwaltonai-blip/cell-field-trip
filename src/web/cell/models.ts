// Every voxel model in the game, sculpted from small functions: the organelles, the cell's skin,
// the submarine and Pip the robot. Each builder returns a VoxGrid; `modelOf` (engine/gfx.ts) turns
// it into a mesh whose pivot is the centre of the grid.
import {VoxGrid, C, glow, glass, hash3, rng} from '../engine/vox.ts';

type Sculpt = (x: number, y: number, z: number, ix: number, iy: number, iz: number) => number;
/** Fill a grid from a function of voxel-centre coordinates measured from the grid centre (in voxels). 0 is air. */
function sculpt(nx: number, ny: number, nz: number, size: number, name: string, fn: Sculpt): VoxGrid {
  const g = new VoxGrid(nx, ny, nz, size, {name}), hx = nx / 2, hy = ny / 2, hz = nz / 2;
  let i = 0;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) g.data[i++] = fn(x + 0.5 - hx, y + 0.5 - hy, z + 0.5 - hz, x, y, z);
  return g;
}
/** Smooth 3D value noise, 0..1. */
function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number, c: number) => hash3(xi + a, yi + b, zi + c, seed);
  const x00 = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * fx, x10 = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * fx;
  const x01 = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * fx, x11 = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * fx;
  const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Pick a shade from a ramp by smooth noise: soft blotches rather than salt and pepper. */
const blotch = (ramp: number[], ix: number, iy: number, iz: number, scale: number, seed: number) => {
  const n = noise3(ix * scale, iy * scale, iz * scale, seed) * 1.5 - 0.25;   // value noise bunches round the middle: stretch it
  return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(n * ramp.length)))];
};

// ---------------------------------------------------------------------------------------------
// The eight organelles

/**
 * An orange bean with a quarter cut away. The cut shows what makes it a mitochondrion: two membranes
 * with a gap between, and the inner one folded into shelves (cristae) across a dark matrix.
 * `dividing` pinches it in two.
 */
export function mitochondrion(dividing = false): VoxGrid {
  const skin = [0xd4501e, 0xe8642c, 0xf27a3e].map(C), fleck = C(0xffa868), gap = C(0x6e2010), inner = C(0xffb98a);
  const fin = C(0xffe2b0), finEdge = C(0xf7bf86), matrix = [0x7d2716, 0x8f2f1c, 0xa33b22].map(C), grain = glow(0xffe36a), dna = C(0x4a140c);
  const a = dividing ? 28 : 21.5, R = 14, bend = dividing ? 0.0036 : 0.0066;
  return sculpt(dividing ? 88 : 74, 44, 32, 0.3, 'mitochondrion', (x, y0, z, ix, iy, iz) => {
    const y = y0 - (x * x * bend - 2.7);   // a slight bean bend
    const cx = clamp(x, -a, a);
    const r = dividing ? R * (0.42 + 0.58 * Math.min(1, Math.abs(x) / 11)) : R;
    const d = Math.hypot(x - cx, y, z);
    if (d > r) return 0;
    // cristae: wavy shelves across the bean
    const wx = x + 1.3 * Math.sin(y * 0.35) + 1.1 * Math.sin(z * 0.3 + 1), k = Math.floor((wx + 200) / 8), f = wx + 200 - k * 8, onFin = f < 2.4;
    const finColour = (f < 0.8 || f > 1.6) && hash3(ix >> 1, iy >> 1, iz >> 1, 11) < 0.07 ? grain : f < 0.8 || f > 1.6 ? finEdge : fin;
    const cut = !dividing && y > 0.5 && z > 0.5 && Math.abs(x) < a + 6;
    if (cut) return onFin && d < r - 4.2 && (k % 2 === 0 ? y < r * 0.56 : z < r * 0.56) ? finColour : 0;
    if (d > r - 2) return hash3(ix >> 1, iy >> 1, iz >> 1, 9) < 0.045 ? fleck : blotch(skin, ix, iy, iz, 0.1, 4);
    if (d > r - 3) return gap;
    if (d > r - 4.4) return inner;
    if (onFin) return finColour;
    const h = hash3(ix, iy, iz, 2);
    return h < 0.014 ? grain : h > 0.985 ? dna : blotch(matrix, ix, iy, iz, 0.22, 6);
  });
}

/**
 * The big purple ball. Outside: a double envelope dotted with glowing pores. One eighth is cut away
 * to show dark chromatin threads (the DNA), clumps of it lining the wall, and the pink nucleolus.
 */
export function nucleus(): VoxGrid {
  const env = [0x7a4cc0, 0x8a5cd0, 0x9b6fde].map(C), gap = C(0x35206c), envIn = C(0xb48ae8), pore = C(0x2a185a), poreGlow = glow(0xd9bcff);
  const plasm = [0xc19ae6, 0xcaa6ec, 0xd6b8f4].map(C), chrom = C(0x4f2d8c), hetero = [0x3d2272, 0x48298a].map(C), nucleolus = [0xae2b66, 0xd13c7c, 0xe6609a].map(C);
  const R = 50, NR = 15.5;
  return sculpt(104, 104, 104, 0.6, 'nucleus', (x, y, z, ix, iy, iz) => {
    const r = Math.hypot(x, y, z);
    if (r > R) return 0;
    if (Math.hypot(x - 10, y - 9, z + 10) < NR) return blotch(nucleolus, ix, iy, iz, 0.28, 5);
    const thread = r < R - 6 && Math.abs(noise3(ix * 0.068, iy * 0.068, iz * 0.068, 1) - 0.5) < 0.04 && Math.abs(noise3(ix * 0.068, iy * 0.068, iz * 0.068, 2) - 0.5) < 0.075;
    const clump = r > R - 12 && r < R - 5 && noise3(ix * 0.105, iy * 0.105, iz * 0.105, 7) > 0.6;
    if (x > 0.6 && y > 0.6 && z < -0.6) return thread ? chrom : clump && r < R - 5.4 ? blotch(hetero, ix, iy, iz, 0.4, 8) : 0;
    if (r > R - 2) {
      // pores on a regular grid wrapped round the ball
      const q = 4.5 / r, px = Math.round(x * q), py = Math.round(y * q), pz = Math.round(z * q), pl = Math.hypot(px, py, pz) || 1;
      const d = Math.hypot(x - px / pl * R, y - py / pl * R, z - pz / pl * R);
      return d < 1.6 ? poreGlow : d < 3.3 ? pore : blotch(env, ix, iy, iz, 0.06, 3);
    }
    if (r > R - 3.3) return gap;
    if (r > R - 5.3) return envIn;
    return thread ? chrom : clump ? blotch(hetero, ix, iy, iz, 0.4, 8) : blotch(plasm, ix, iy, iz, 0.1, 9);
  });
}

/**
 * Curved sacs nested like the letter C around a vertical axis (the pivot): each one two membranes with
 * a pale space between, which shows along the ragged edges. With `rough`, the sacs are studded with
 * ribosomes. Lengths are in metres; `S` is the voxel size.
 */
export function erStack(o: {S: number; r0: number; n: number; gap: number; span: number; height: number; rough: boolean; seed: number}): VoxGrid {
  const {S, n, span, rough, seed} = o, r0 = o.r0 / S, gap = o.gap / S, height = o.height / S;
  const sheets = (rough ? [0x2f58bd, 0x3d6fd8, 0x4c7fe6] : [0x25a696, 0x2fc4b2, 0x45d3c2]).map(C), lumen = C(rough ? 0xa9c4ff : 0xb4f2ea), dots = [C(0x8b1e3f), C(0x6e1632)];
  const ro = r0 + (n - 1) * gap + 4, side = 2 * Math.ceil(ro) + 2, thick = Math.max(1, 0.55 / S);
  return sculpt(side, 2 * Math.ceil(height) + 4, side, S, rough ? 'rough-er' : 'er', (x, y, z, ix, iy, iz) => {
    const r = Math.hypot(x, z);
    if (r < r0 - 4 || r > ro) return 0;
    const th = Math.atan2(x, z), edge = span / 2 - Math.abs(th);
    if (edge < 0) return 0;
    const k = Math.round((r - r0) / gap);
    if (k < 0 || k >= n) return 0;
    const ym = y * S, rm = r * S;
    // ragged ends and a wavy top and bottom edge
    if (edge * rm < 1 + 3.2 * noise3(ym * 0.33, k * 3.1, 0, seed)) return 0;
    const h = height * (0.72 + 0.28 * Math.sin(th * 3.1 + k * 2.1 + seed));
    if (Math.abs(y) > h) return 0;
    const e = Math.abs(r - (r0 + k * gap + Math.sin(th * o.r0 * 0.5 + ym * 0.37 + k * 1.7) * 0.55 / S));
    if (e <= thick) {
      if (noise3(ix * S * 0.25, iy * S * 0.25, iz * S * 0.25, seed + k) > 0.8) return 0;   // windows through the sac
      return e < thick - 1 ? lumen : sheets[(k + (noise3(ix * S * 0.2, iy * S * 0.2, iz * S * 0.2, seed + 40) > 0.55 ? 1 : 0)) % 3];
    }
    if (rough && e <= thick + 1 && Math.abs(y) < h - 1 && hash3(ix, iy, iz, seed) < 0.08) return dots[(ix + iy) & 1];
    return 0;
  });
}

/** A loose net of smooth turquoise tubes: no ribosomes anywhere. */
export function smoothER(seed: number): VoxGrid {
  const g = new VoxGrid(84, 66, 84, 0.4, {name: 'smooth-er'}), r = rng(seed);
  const shade = [0x25a898, 0x2fc4b2, 0x3fd0bf].map(C), knots = [0x58d9c8, 0x78e6d8].map(C);
  const tube = (x: number, y: number, z: number) => blotch(shade, x, y, z, 0.16, seed), knot = (x: number, y: number, z: number) => blotch(knots, x, y, z, 0.3, seed);
  const nodes: [number, number, number][][][] = [];
  for (let i = 0; i < 3; i++) { nodes.push([]); for (let j = 0; j < 3; j++) { nodes[i].push([]); for (let k = 0; k < 3; k++) nodes[i][j].push([42 + (i - 1) * 24 + (r() - 0.5) * 12, 33 + (j - 1) * 18 + (r() - 0.5) * 9, 42 + (k - 1) * 24 + (r() - 0.5) * 12]); } }
  const run = (a: [number, number, number], b: [number, number, number]) => {
    const m = [(a[0] + b[0]) / 2 + (r() - 0.5) * 13, (a[1] + b[1]) / 2 + (r() - 0.5) * 10, (a[2] + b[2]) / 2 + (r() - 0.5) * 13], fat = 2.9 + r() * 0.6;
    for (let s = 0; s <= 40; s++) {
      const t = s / 40, u = 1 - t, w = fat + 0.5 * Math.sin(t * 9 + a[0]);
      g.blob(u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], u * u * a[2] + 2 * u * t * m[2] + t * t * b[2], w, w, w, tube);
    }
  };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
    if (i < 2 && r() < 0.74) run(nodes[i][j][k], nodes[i + 1][j][k]);
    if (j < 2 && r() < 0.74) run(nodes[i][j][k], nodes[i][j + 1][k]);
    if (k < 2 && r() < 0.74) run(nodes[i][j][k], nodes[i][j][k + 1]);
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) if (g.get(Math.floor(nodes[i][j][k][0]), Math.floor(nodes[i][j][k][1]), Math.floor(nodes[i][j][k][2]))) g.blob(...nodes[i][j][k], 4.4, 4.4, 4.4, knot);
  return g;
}

const GOLGI_VESICLES: [number, number, number, number][] = [
  [-39, 13, 4, 3.4], [39, 16, -6, 3.7], [-34, 21, -9, 2.9], [31, 24, 10, 3.1], [0, 26, 14, 3.3], [9, -26, -13, 2.9], [-20, 24, 13, 2.6],
  [-42, 4, -8, 2.3], [42, 7, 9, 2.5], [18, 27, -12, 2.2], [-8, -27, 10, 2.4], [-28, -20, -2, 2.1],
];
/** A stack of bowed golden pancakes, pale on one face and deep on the other, with swollen, holey rims and vesicles budding off. */
export function golgi(): VoxGrid {
  const layers = [[0xffe27a, 0xffd95a], [0xfccf52, 0xf9c846], [0xf6bf3c, 0xf2b632], [0xeeac2c, 0xe9a326], [0xe69a22, 0xe0911e], [0xda871b, 0xd47e18]].map(p => p.map(C));
  const rim = C(0xfff0a8), vesicle = C(0xffe58a), shine = glow(0xfff6c8), s = 1 / 0.7;
  return sculpt(92, 68, 58, 0.35, 'golgi', (x, y, z, ix, iy, iz) => {
    for (let k = 0; k < 6; k++) {
      const a = (25 - Math.abs(k - 2.2) * 2.2) * s, b = (13 - Math.abs(k - 2.5) * 0.8) * s, q = (x / a) ** 2 + (z / b) ** 2;
      if (q > 1) continue;
      const yc = ((k - 2.5) * 5.2 - 3) * s + 0.013 / s * x * x;
      if (Math.abs(y - yc) > (1.1 + 1.5 * q * q) * s) continue;
      if (q > 0.5 && q < 0.93 && noise3(ix * 0.21, k * 5.3, iz * 0.21, 12) > 0.74) return 0;   // the rims are full of holes
      return q > 0.9 ? rim : layers[k][noise3(ix * 0.14, iy * 0.14, iz * 0.14, 20 + k) > 0.5 ? 0 : 1];
    }
    for (const v of GOLGI_VESICLES) { const d = Math.hypot(x - v[0], y - v[1], z - v[2]); if (d < v[3]) return d > v[3] - 1.5 && x - v[0] > 0.3 && y - v[1] > 0.3 ? shine : vesicle; }
    return 0;
  });
}
/** One loose vesicle, for a Golgi that is shipping a package. */
export function vesicle(): VoxGrid {
  const c = C(0xffe58a), hi = glow(0xfff6c8);
  return sculpt(12, 12, 12, 0.35, 'vesicle', (x, y, z) => { const r = Math.hypot(x, y, z); return r > 4.8 ? 0 : x > 0.5 && y > 0.5 && z > 0.5 && r > 3 ? hi : c; });
}

/**
 * A speckled green ball with a wedge cut out: inside its skin is a soup of enzymes (the bright and
 * dark grains). `digesting` adds a worn-out chunk it is busy breaking down.
 */
export function lysosome(seed: number, digesting = false): VoxGrid {
  const body = [0x7cc040, 0x8fd14f, 0xa2de62].map(C), dark = C(0x4f9a2c), spark = glow(0xf2ff9a), wall = C(0x3f8424), soup = [0xb9ea78, 0xc8f08c].map(C);
  const enzyme = C(0x2f6e1c), junk = C(0x9a8676), junkDark = C(0x6f5f52), R = 16.5;
  return sculpt(digesting ? 52 : 36, 36, 36, 0.3, 'lysosome', (x0, y, z, ix, iy, iz) => {
    const x = digesting ? x0 + 6.5 : x0, r = Math.hypot(x, y, z);
    if (digesting) {
      const dj = Math.hypot((x - 19) / 1.25, y - 1.5, z + 1.5);
      if (dj < 7.6 && r > R - 0.8) return noise3(ix * 0.32, iy * 0.32, iz * 0.32, 3) > 0.55 ? junkDark : junk;
    }
    if (r > R) return 0;
    if (x < -0.5 && y > 0.5 && z > 0.5) return 0;
    if (r > R - 1.7) {
      const h = hash3(ix >> 1, iy >> 1, iz >> 1, seed);
      return h < 0.15 ? dark : h > 0.96 ? spark : blotch(body, ix, iy, iz, 0.12, seed);
    }
    if (r > R - 3) return wall;
    const h = hash3(ix >> 1, iy >> 1, iz >> 1, seed + 5);
    return h < 0.1 ? enzyme : h > 0.9 ? spark : blotch(soup, ix, iy, iz, 0.2, seed);
  });
}

/** Two pink barrels at right angles. Each barrel is nine slanted blades, and each blade is three tiny tubes side by side. */
export function centrioles(): VoxGrid {
  const tubes = [0xd94a8c, 0xf06aa8, 0xff8fc0].map(C), cap = C(0xffd0e4), hub = C(0xa8306a), spoke = C(0xc85a94);
  const TAU = Math.PI * 2;
  const barrel = (u: number, v: number, w: number): number => {
    if (Math.abs(u) > 15.5) return 0;
    const rho = Math.hypot(v, w);
    if (rho > 13) return 0;
    const turn = (Math.atan2(w, v) / TAU + 1) * 9;
    if (u < -7) {   // the cartwheel at one end: a hub with nine spokes
      if (rho < 2.1) return hub;
      if (rho < 6.4 && Math.abs(turn - Math.floor(turn) - 0.5) * TAU / 9 * rho < 0.75) return spoke;
    }
    if (rho < 5) return 0;
    const blade = Math.floor(turn);
    for (let b = blade - 1; b <= blade + 1; b++) for (let j = 0; j < 3; j++) {
      const rj = 7 + j * 2.15, aj = (b + 0.5) / 9 * TAU + (j - 1) * 0.21;
      if (Math.hypot(v - rj * Math.cos(aj), w - rj * Math.sin(aj)) < 1.5) return Math.abs(u) > 13.4 ? cap : tubes[j];
    }
    return 0;
  };
  return sculpt(60, 34, 28, 0.25, 'centrioles', (x, y, z) => barrel(y, x + 15.5, z) || barrel(x - 13, y + 3, -z));
}

/** A see-through storage bubble with stored bits adrift inside. `size` is its radius in metres times 4/3. */
export function vacuole(size: number, seed: number): VoxGrid {
  const water = glass(0x9fd8ff), frost = C(0xe4f5ff), rim = glass(0xd9f0ff), r = rng(seed), R = size * 1.5;
  const bits: [number, number, number, number, number, boolean][] = [];
  const colours = [C(0xfff1a8), C(0xff9fb0), C(0xb8f0c0), C(0xffffff), glow(0xfff6c8)];
  for (let i = 0; i < 11; i++) { const u = r() * 6.283, v = (r() - 0.5) * 2, d = R * 0.66 * Math.cbrt(r()), s = Math.sqrt(1 - v * v); bits.push([Math.cos(u) * s * d, v * d, Math.sin(u) * s * d, 1.3 + r() * 2.1, colours[i % colours.length], r() < 0.5]); }
  const n = 2 * Math.ceil(R) + 2;
  return sculpt(n, n, n, 0.5, 'vacuole', (x, y, z, ix, iy, iz) => {
    const d = Math.hypot(x, y, z);
    if (d > R) return 0;
    for (const b of bits) if ((b[5] ? Math.hypot(x - b[0], y - b[1], z - b[2]) : Math.max(Math.abs(x - b[0]), Math.abs(y - b[1]), Math.abs(z - b[2]))) < b[3]) return b[4];
    if (d > R - 1.2) {
      // frost flecks, and a bright crescent where the light catches the bubble
      const glint = x < -R * 0.2 && y > R * 0.3 && y < R * 0.62 && z > 0 && Math.abs(Math.hypot(x + R * 0.1, z) - R * 0.62) < 1.6;
      return glint || hash3(ix, iy, iz, seed) < 0.05 ? frost : rim;
    }
    return water;
  });
}

// ---------------------------------------------------------------------------------------------
// Bonus finds and scenery

/** A row of ribosomes reading one strand of messenger RNA. */
export function ribosomes(): VoxGrid {
  const big = [0x94633a, 0xa06e42, 0xae7b4c].map(C), small = [0xd4a166, 0xe0b176, 0xeabf88].map(C), seam = C(0x6a4226), strand = C(0xff8ad0), strandLight = C(0xffc0e2);
  return sculpt(90, 32, 28, 0.3, 'ribosomes', (x, y, z, ix, iy, iz) => {
    const sy = 4 * Math.sin(x * 0.135), sz = 3.3 * Math.cos(x * 0.1);
    // the message they are all reading: a ribbon threaded through the gap between each one's two halves
    if (Math.abs(x) < 42 && Math.hypot(y - sy, z - sz) < 1.1) return (ix >> 2) % 3 ? strand : strandLight;
    for (let c = -32; c <= 32; c += 16) {
      const cy = 4 * Math.sin(c * 0.135), cz = 3.3 * Math.cos(c * 0.1);
      const dBig = Math.hypot((x - c) * 0.95, (y - cy + 4.4) * 1.12, z - cz), dSmall = Math.hypot(x - c, (y - cy - 3.5) * 1.3, (z - cz) * 0.92);
      if (dBig < 5.1) return y - cy > -1.1 ? seam : blotch(big, ix, iy, iz, 0.22, c + 40);
      if (dSmall < 3.6) return y - cy < 1.1 ? seam : blotch(small, ix, iy, iz, 0.22, c + 60);
    }
    return 0;
  });
}

/** A length of the cell's skeleton for a motor protein to walk along (runs along x). */
export function microtubule(): VoxGrid {
  const a = C(0xcfd8ff), b = C(0xa5b2f0);
  return sculpt(200, 8, 8, 0.5, 'microtubule', (x, y, z, ix, iy, iz) => Math.hypot(y, z) > 2.7 ? 0 : (ix + iy * 2 + iz * 3) % 6 < 3 ? a : b);
}
/** The cargo bubble a motor protein carries. */
export function cargo(): VoxGrid {
  const shell = glass(0xff9fd6), dotc = C(0xffe0f2), core = glow(0xffd0ec);
  return sculpt(22, 22, 22, 0.4, 'cargo', (x, y, z, ix, iy, iz) => { const r = Math.hypot(x, y, z); return r > 9.5 ? 0 : r < 3 ? core : r > 8.3 && hash3(ix >> 1, iy >> 1, iz >> 1, 4) < 0.22 ? dotc : shell; });
}
/** The motor protein's legs: an upside-down V. */
export function motorLegs(): VoxGrid {
  const g = new VoxGrid(12, 16, 6, 0.4, {name: 'motor-legs'}), c = C(0xf2f6ff);
  g.line(6, 15, 3, 2.5, 0, 3, c, 2).line(6, 15, 3, 9.5, 0, 3, c, 2);
  return g;
}
export function motorFoot(): VoxGrid {
  const g = new VoxGrid(6, 4, 8, 0.4, {name: 'motor-foot'});
  g.box(0, 0, 0, 6, 4, 8, C(0x39c0d8)).box(0, 3, 0, 6, 4, 8, C(0x7fe0f0));
  return g;
}

/** A worn-out scrap of the cell, waiting for a lysosome to find it. */
export function debris(): VoxGrid {
  const a = C(0x9a8676), b = C(0x6f5f52), c = C(0xb9a48e);
  return sculpt(14, 12, 12, 0.3, 'debris', (x, y, z, ix, iy, iz) => {
    const n = noise3(ix * 0.4, iy * 0.4, iz * 0.4, 31);
    if (Math.hypot(x * 0.8, y, z) > 3.2 + n * 3.4) return 0;
    return n > 0.62 ? b : n < 0.4 ? c : a;
  });
}

/** A sugar molecule to toss: glucose is a ring of six, drawn here as a glowing hexagon. */
export function sugar(): VoxGrid {
  const c = glow(0xffffff), o = glow(0xff9a8a);
  return sculpt(12, 12, 3, 0.085, 'sugar', (x, y) => {
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.52; if (Math.hypot(x - 4 * Math.cos(a), y - 4 * Math.sin(a)) < 1.75) return i === 0 ? o : c; }
    return 0;
  });
}

const HEADS = [0xe0a038, 0xe7a63a, 0xedb044, 0xf2b84b], HEADS_IN = [0x1d2c62, 0x22346e, 0x283c7c, 0x2e448a], TAILS = 0xfbe6ad;
/**
 * The cell's skin: a ball shell of radius `R` metres with a gate (a channel protein) wherever `holes` points.
 * With `gate`, this is the fine round patch (`reach` metres across) around that one gate, channel and all;
 * without it, the coarse rest of the ball with those patches left out.
 */
export function membrane(S: number, R: number, holes: [number, number, number][], reach: number, gate?: number): VoxGrid {
  const heads = HEADS.map(C), headsIn = HEADS_IN.map(C), tails = C(TAILS), proteinsIn = [C(0x1f5a66), C(0x6a3358), C(0x34408a)], lamps = [glow(0x7fdcff), glow(0xffd9a0), glow(0xc9b0ff)], chanA = C(0x9b5de5), chanB = C(0x7b3fc8), proteins = [C(0x3aa6a0), C(0xd9628a), C(0x5a6fd8)];
  const h0 = gate === undefined ? null : holes[gate], T = Math.max(5, S);
  const centre = h0 ? [h0[0] * R, h0[1] * R, h0[2] * R] : [0, 0, 0];
  const n = 2 * Math.ceil(((h0 ? reach : R) + 10) / S);
  // two directions square to the gate, to split the channel protein into staves
  let ux = 0, uy = 0, uz = 0, wx = 0, wy = 0, wz = 0;
  if (h0) {
    const ax = Math.abs(h0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    ux = ax[1] * h0[2] - ax[2] * h0[1]; uy = ax[2] * h0[0] - ax[0] * h0[2]; uz = ax[0] * h0[1] - ax[1] * h0[0];
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    wx = h0[1] * uz - h0[2] * uy; wy = h0[2] * ux - h0[0] * uz; wz = h0[0] * uy - h0[1] * ux;
  }
  const g = sculpt(n, n, n, S, h0 ? 'membrane-gate' : 'membrane', (vx, vy, vz, ix, iy, iz) => {
    const x = centre[0] + vx * S, y = centre[1] + vy * S, z = centre[2] + vz * S, r = Math.hypot(x, y, z);
    if (Math.abs(r - R) > 12) return 0;
    if (h0) {
      const along = x * h0[0] + y * h0[1] + z * h0[2], rho = Math.sqrt(Math.max(0, r * r - along * along));
      if (along <= 0 || rho > reach + 3) return 0;
      if (rho < 12.5) return 0;
      if (rho < 20 && Math.abs(r - R) < 10) return Math.floor((Math.atan2(x * wx + y * wy + z * wz, x * ux + y * uy + z * uz) / Math.PI + 1) * 2) % 2 ? chanA : chanB;
    } else for (const h of holes) {
      const along = x * h[0] + y * h[1] + z * h[2];
      if (along > 0 && r * r - along * along < reach * reach) return 0;
    }
    // proteins floating in the skin
    const q = 9 / r, px = Math.round(x * q), py = Math.round(y * q), pz = Math.round(z * q), ph = hash3(px, py, pz, 7);
    if (ph < 0.2) {
      const pl = Math.hypot(px, py, pz) || 1, off = Math.hypot(x - px / pl * R, y - py / pl * R, z - pz / pl * R);
      // some of them are open channels: from inside, a little window of light
      if (r < R && ph < 0.085 && off < 4.3) return lamps[Math.floor(ph * 400) % 3];
      if (off < 6.5) return (r < R ? proteinsIn : proteins)[Math.floor(ph * 15) % 3];
    }
    const e = Math.abs(r - R);
    if (e > T) return 0;
    return e < T - S ? tails : blotch(r < R ? headsIn : heads, x, y, z, 0.045, 2);
  });
  g.origin.set(centre[0] - n * S / 2, centre[1] - n * S / 2, centre[2] - n * S / 2);
  g.chunk = h0 ? 64 : 12;
  return g;
}

// ---------------------------------------------------------------------------------------------
// The submarine (nose toward -z) and its propeller

export function submarine(): VoxGrid {
  const yellow = C(0xf5c518), under = C(0xd9a514), band = C(0x22252b), light = glow(0xfff3b0), port = glow(0x9fe8ff), portRim = C(0x3a4250);
  const dome = glass(0x8fe3ff), collar = C(0x4a5260), fin = C(0xe2472a), grey = C(0x8a94a6), dark = C(0x4a5260);
  return sculpt(30, 36, 64, 0.14, 'submarine', (x, y, z) => {
    // periscope
    if (Math.abs(x) < 1 && Math.abs(z - 4) < 1 && y > 6 && y < 17) return grey;
    if (Math.abs(x) < 1 && y >= 15 && y < 17 && z > -1 && z < 5) return z < 0 ? port : grey;
    // tail fins and side planes
    if (z > 12 && z < 25) {
      const taper = 12 - (25 - z) * 0.1 - Math.max(0, z - 19) * 1.2;
      if (Math.abs(x) < 1 && Math.abs(y) < taper) return fin;
      if (Math.abs(y) < 1 && Math.abs(x) < taper) return fin;
    }
    // skids
    for (const sx of [-6, 6]) {
      if (Math.hypot(x - sx, y + 11) < 1.5 && z > -14 && z < 10) return dark;
      if (Math.abs(x - sx) < 0.8 && y > -11 && y < -7 && (Math.abs(z + 9) < 1 || Math.abs(z - 5) < 1)) return dark;
    }
    const d = Math.hypot(x, y * 1.08, z - clamp(z, -16, 14));
    if (d <= 9) {
      if (z < -21 && Math.hypot(Math.abs(x) - 4, y + 2) < 1.7) return light;
      if (Math.abs(x) > 6.2) for (const pz of [-6, 5]) { const pr = Math.hypot(z - pz, y - 2.5); if (pr < 2.2) return port; if (pr < 3.1) return portRim; }
      if (Math.abs(y + 1.5) < 1.1 && d > 7) return band;
      return y < -5.5 ? under : yellow;
    }
    // the bubble the passengers look out of
    const dd = Math.hypot(x, y - 9, z + 8);
    if (dd <= 6.6 && y > 6.4) return y < 8 ? collar : dome;   // solid glass: a hollow bubble would show its inner faces to the passengers
    return 0;
  });
}
export function propeller(): VoxGrid {
  const blade = C(0xb9c2d0), hub = C(0x4a5260);
  return sculpt(18, 18, 4, 0.14, 'propeller', (x, y) => { const r = Math.hypot(x, y); return r < 2.2 ? hub : r < 8.5 && (Math.abs(x) < 1.3 || Math.abs(y) < 1.3) ? blade : 0; });
}

// ---------------------------------------------------------------------------------------------
// Pip the robot, in parts so it can move. It faces +z. Voxels are 0.05.

const PIP = 0.05, SHELL = 0xf6edd9, SHELL_D = 0xdccfb4, DARK = 0x1e2a36, TEAL = 0x2f8f9d, ORANGE = 0xe2672a;
const rounded = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) =>
  Math.hypot(Math.max(Math.abs(x) - hx + r, 0), Math.max(Math.abs(y) - hy + r, 0), Math.max(Math.abs(z) - hz + r, 0)) <= r;

export function pipBody(): VoxGrid {
  const shell = C(SHELL), shade = C(SHELL_D), panel = C(TEAL), slot = C(0x10161d), b1 = glow(0xff6b5a), b2 = glow(0xffd24a), b3 = glow(0x7be36a), trim = C(ORANGE);
  return sculpt(22, 20, 18, PIP, 'pip-body', (x, y, z) => {
    if (!rounded(x, y, z, 10, 9, 8, 3)) return 0;
    if (z > 6.9) {
      if (Math.abs(x) < 6.5 && y > 1.4 && y < 3.6) return slot;
      if (y > -5 && y < -3) { if (Math.abs(x + 4) < 1) return b1; if (Math.abs(x) < 1) return b2; if (Math.abs(x - 4) < 1) return b3; }
      if (Math.abs(x) < 8 && Math.abs(y) < 7) return panel;
    }
    if (y > 7.9) return trim;
    return y < -6 ? shade : shell;
  });
}
export function pipHead(): VoxGrid {
  const shell = C(SHELL), plate = C(DARK), bolt = C(ORANGE), shade = C(SHELL_D);
  return sculpt(28, 20, 20, PIP, 'pip-head', (x, y, z) => {
    if (Math.abs(x) > 11.5 && Math.abs(x) < 13.5 && Math.hypot(y, z) < 3.2) return bolt;
    if (!rounded(x, y, z, 12, 8.5, 9, 3.5)) return 0;
    if (z > 7.9 && Math.abs(x) < 10 && Math.abs(y) < 6.4) return plate;
    return y < -6.5 ? shade : shell;
  });
}
/** White, so the material's colour sets the eye's mood. */
export function pipEye(): VoxGrid {
  const white = glow(0xffffff), pupil = C(0x0c1118), shine = glow(0xffffff);
  return sculpt(14, 14, 3, PIP, 'pip-eye', (x, y, z) => {
    const r = Math.hypot(x, y);
    if (r > 6) return 0;
    if (z > 0.4) return r < 2.6 ? (x < -0.4 && y > 0.4 && r < 2.4 && r > 1 ? shine : pupil) : 0;
    return r > 4.6 || r < 3.8 ? white : z > -0.6 ? 0 : white;
  });
}
export function pipMouth(): VoxGrid {
  const g = new VoxGrid(10, 3, 1, PIP, {name: 'pip-mouth'}), c = glow(0xffffff);
  g.box(1, 0, 0, 9, 1, 1, c).box(0, 1, 0, 1, 2, 1, c).box(9, 1, 0, 10, 2, 1, c);
  return g;
}
export function pipAntenna(): VoxGrid {
  const g = new VoxGrid(4, 9, 4, PIP, {name: 'pip-antenna'});
  g.box(1, 0, 1, 3, 9, 3, C(0x8a94a6)).box(0, 0, 0, 4, 2, 4, C(ORANGE));
  return g;
}
export function pipBulb(): VoxGrid {
  const c = glow(0xffffff);
  return sculpt(6, 6, 6, PIP, 'pip-bulb', (x, y, z) => Math.hypot(x, y, z) < 2.8 ? c : 0);
}
export function pipArm(): VoxGrid {
  const g = new VoxGrid(6, 14, 6, PIP, {name: 'pip-arm'});
  g.box(1, 4, 1, 5, 14, 5, C(SHELL_D)).box(0, 11, 0, 6, 14, 6, C(ORANGE)).box(0, 0, 0, 6, 4, 6, C(TEAL)).carve(2, 0, 0, 4, 2, 6);
  return g;
}
export function pipTread(): VoxGrid {
  const tread = C(0x2a2f3a), wheel = C(0x8a94a6);
  return sculpt(8, 8, 22, PIP, 'pip-tread', (x, y, z) => {
    if (Math.hypot(y, z - clamp(z, -7, 7)) > 4) return 0;
    if (Math.abs(x) > 3 && (Math.hypot(y, z + 7) < 2 || Math.hypot(y, z - 7) < 2 || Math.hypot(y, z) < 2)) return wheel;
    return tread;
  });
}
/** The round platform Pip stands on in the lab. */
export function labStage(): VoxGrid {
  const top = C(0x1f5c6a), ring = glow(0x6fe3ff), side = C(0x143c48), mark = C(0x2b7a8a);
  return sculpt(80, 5, 80, 0.05, 'lab-stage', (x, y, z) => {
    const r = Math.hypot(x, z);
    if (r > 39) return 0;
    if (y < 1.4) return side;
    return r > 33 && r < 35.5 ? ring : (Math.floor(r / 6) % 2 ? mark : top);
  });
}
