// Voxel grids, a shared palette and a greedy mesher with baked ambient occlusion.
//
// Everything in rev2 is made of small flat-coloured cubes (MagicaVoxel style), not textured
// 1 m blocks. A VoxGrid is a box of voxels of one size (metres per voxel). Worlds are a few big
// grids (terrain, a building) plus many small "model" grids (a desk, a pine, a person).
import * as THREE from 'three';

export const OPAQUE = 0, GLOW = 1, GLASS = 2;

/** One palette for the whole game, so any model can be pasted into any grid. Index 0 is air. */
class Palette {
  hex: number[] = [0];
  kind: number[] = [0];
  rgb: number[] = [0, 0, 0]; // linear, 3 per entry
  private map = new Map<number, number>();
  index(hex: number, kind = OPAQUE): number {
    const key = hex + kind * 0x1000000;
    let i = this.map.get(key);
    if (i === undefined) {
      i = this.hex.length;
      if (i > 65535) throw Error('Palette is full');
      this.hex.push(hex); this.kind.push(kind);
      const c = new THREE.Color(hex);
      this.rgb.push(c.r, c.g, c.b);
      this.map.set(key, i);
    }
    return i;
  }
}
export const palette = new Palette();

/** Palette index for a solid colour. `C(0x8a6a42)` */
export const C = (hex: number) => palette.index(hex, OPAQUE);
/** Unlit, full-bright colour (lamps, screens, embers). */
export const glow = (hex: number) => palette.index(hex, GLOW);
/** See-through colour (windows, display cases, water). */
export const glass = (hex: number) => palette.index(hex, GLASS);

/** Deterministic 0..1 hash of integer coordinates. */
export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Smooth 2D value noise, 0..1. */
export function noise2(x: number, z: number, seed = 0): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash3(xi, 0, zi, seed), b = hash3(xi + 1, 0, zi, seed), c = hash3(xi, 0, zi + 1, seed), d = hash3(xi + 1, 0, zi + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
/** Fractal noise, 0..1. */
export function fbm2(x: number, z: number, seed = 0, octaves = 4): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) { sum += noise2(x, z, seed + i * 17) * amp; total += amp; x *= 2.03; z *= 2.03; amp *= 0.5; }
  return sum / total;
}
/** Small seeded random generator: `const r = rng(7); r()` gives 0..1. */
export function rng(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; s ^= s >>> 13; s = Math.imul(s, 3266489909); return ((s ^ (s >>> 16)) >>> 0) / 4294967296; };
}

/** Lighter / darker versions of one colour, for a hand-placed voxel look. */
export function shades(hex: number, count = 4, spread = 0.07, kind = OPAQUE): number[] {
  const base = new THREE.Color(hex), hsl = {h: 0, s: 0, l: 0};
  base.getHSL(hsl, THREE.SRGBColorSpace);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const c = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0.02, Math.min(0.98, hsl.l + t * spread * 2)), THREE.SRGBColorSpace);
    out.push(palette.index(c.getHex(THREE.SRGBColorSpace), kind));
  }
  return out;
}
/** Pick one entry of a list by position, the same every time. */
export const pick = (list: number[], x: number, y: number, z: number, seed = 0) => list[Math.floor(hash3(x, y, z, seed) * list.length) % list.length];

export type VoxFn = (x: number, y: number, z: number) => number;
type Paint = number | number[] | VoxFn;

export interface GridOptions {
  /** World position of the grid's minimum corner, metres. */
  origin?: [number, number, number];
  /** Chunk edge in voxels along x and z for meshing (smaller = cheaper edits). */
  chunk?: number;
  /** Players and rays collide with this grid. */
  collide?: boolean;
  /** Solid all the way down under its surface, with no caves or overhangs (terrain). Only the surface band is meshed, which makes edits much cheaper. */
  heightfield?: boolean;
  name?: string;
}

export class VoxGrid {
  data: Uint16Array;
  origin: THREE.Vector3;
  chunk: number;
  collide: boolean;
  heightfield: boolean;
  name: string;
  constructor(public nx: number, public ny: number, public nz: number, public size = 0.125, options: GridOptions = {}) {
    this.nx = nx | 0; this.ny = ny | 0; this.nz = nz | 0;
    this.data = new Uint16Array(this.nx * this.ny * this.nz);
    this.origin = new THREE.Vector3(...(options.origin ?? [0, 0, 0]));
    this.chunk = options.chunk ?? 64;
    this.collide = options.collide ?? true;
    this.heightfield = options.heightfield ?? false;
    this.name = options.name ?? 'grid';
  }
  /** Metres to voxels (rounded). */
  v(metres: number): number { return Math.round(metres / this.size); }
  inside(x: number, y: number, z: number): boolean { return x >= 0 && y >= 0 && z >= 0 && x < this.nx && y < this.ny && z < this.nz; }
  at(x: number, y: number, z: number): number { return (y * this.nz + z) * this.nx + x; }
  get(x: number, y: number, z: number): number { return this.inside(x, y, z) ? this.data[(y * this.nz + z) * this.nx + x] : 0; }
  set(x: number, y: number, z: number, c: number): void { if (this.inside(x, y, z)) this.data[(y * this.nz + z) * this.nx + x] = c; }
  private paint(p: Paint, x: number, y: number, z: number): number {
    return typeof p === 'number' ? p : typeof p === 'function' ? p(x, y, z) : p[Math.floor(hash3(x, y, z) * p.length) % p.length];
  }
  /** Fill the half-open box [x0,x1) x [y0,y1) x [z0,z1). `c` may be a colour, a list to pick from, or a function. A function may return -1 to leave a voxel untouched. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Paint): this {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); z0 = Math.max(0, Math.round(z0));
    x1 = Math.min(this.nx, Math.round(x1)); y1 = Math.min(this.ny, Math.round(y1)); z1 = Math.min(this.nz, Math.round(z1));
    const simple = typeof c === 'number';
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
      const row = (y * this.nz + z) * this.nx;
      if (simple) this.data.fill(c as number, row + x0, row + x1);
      else for (let x = x0; x < x1; x++) { const value = this.paint(c, x, y, z); if (value >= 0) this.data[row + x] = value; }
    }
    return this;
  }
  /** Only the outer shell of a box, `t` voxels thick (walls, floor and ceiling of a room). */
  shell(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Paint, t = 1): this {
    this.box(x0, y0, z0, x1, y0 + t, z1, c).box(x0, y1 - t, z0, x1, y1, z1, c);
    this.box(x0, y0, z0, x0 + t, y1, z1, c).box(x1 - t, y0, z0, x1, y1, z1, c);
    return this.box(x0, y0, z0, x1, y1, z0 + t, c).box(x0, y0, z1 - t, x1, y1, z1, c);
  }
  /** Empty a box (cut a doorway or window). */
  carve(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this { return this.box(x0, y0, z0, x1, y1, z1, 0); }
  /** Vertical cylinder centred at (cx, cz) in voxel units (may be fractional), from y0 to y1. */
  cyl(cx: number, cz: number, y0: number, y1: number, r: number, c: Paint): this {
    const r2 = r * r;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(this.ny, Math.round(y1)); y++)
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
        if (dx * dx + dz * dz <= r2 && this.inside(x, y, z)) { const value = this.paint(c, x, y, z); if (value >= 0) this.data[this.at(x, y, z)] = value; }
      }
    return this;
  }
  /** Horizontal cylinder along x (axis 'x') or z (axis 'z'): logs, wheels, pipes. */
  cylH(axis: 'x' | 'z', a0: number, a1: number, cy: number, cb: number, r: number, c: Paint): this {
    const r2 = r * r;
    for (let a = Math.round(a0); a < Math.round(a1); a++)
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let b = Math.floor(cb - r); b <= Math.ceil(cb + r); b++) {
        const dy = y + 0.5 - cy, db = b + 0.5 - cb;
        if (dy * dy + db * db > r2) continue;
        const x = axis === 'x' ? a : b, z = axis === 'x' ? b : a;
        if (this.inside(x, y, z)) { const value = this.paint(c, x, y, z); if (value >= 0) this.data[this.at(x, y, z)] = value; }
      }
    return this;
  }
  /** Ellipsoid centred at (cx, cy, cz) with radii (rx, ry, rz), voxel units. */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: Paint): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, dz = (z + 0.5 - cz) / rz;
      if (dx * dx + dy * dy + dz * dz <= 1 && this.inside(x, y, z)) { const value = this.paint(c, x, y, z); if (value >= 0) this.data[this.at(x, y, z)] = value; }
    }
    return this;
  }
  /** A straight run of voxels between two points, `t` voxels thick. */
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Paint, t = 1): this {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.5)), h = t / 2;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, z = z0 + (z1 - z0) * k;
      if (t <= 1) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); if (this.inside(xi, yi, zi)) { const value = this.paint(c, xi, yi, zi); if (value >= 0) this.data[this.at(xi, yi, zi)] = value; } }
      else this.box(x - h, y - h, z - h, x + h, y + h, z + h, c);
    }
    return this;
  }
  /** Stamp another grid (same voxel size) into this one. `turns` rotates by 90 degrees about y, clockwise seen from above. */
  paste(src: VoxGrid, px: number, py: number, pz: number, turns = 0, keepAir = true): this {
    turns = ((turns % 4) + 4) % 4;
    for (let y = 0; y < src.ny; y++) for (let z = 0; z < src.nz; z++) for (let x = 0; x < src.nx; x++) {
      const c = src.data[src.at(x, y, z)];
      if (c === 0 && keepAir) continue;
      let tx = x, tz = z;
      if (turns === 1) { tx = src.nz - 1 - z; tz = x; } else if (turns === 2) { tx = src.nx - 1 - x; tz = src.nz - 1 - z; } else if (turns === 3) { tx = z; tz = src.nx - 1 - x; }
      this.set(px + tx, py + y, pz + tz, c);
    }
    return this;
  }
  /** Highest filled voxel y in a column at or below `from`, or -1. */
  top(x: number, z: number, from = this.ny - 1): number {
    if (x < 0 || z < 0 || x >= this.nx || z >= this.nz) return -1;
    for (let y = Math.min(this.ny - 1, from); y >= 0; y--) if (this.data[this.at(x, y, z)] !== 0) return y;
    return -1;
  }
  /** Voxel bounds of everything that is not air: [x0,y0,z0,x1,y1,z1] (max is exclusive) or null. */
  bounds(): [number, number, number, number, number, number] | null {
    let x0 = this.nx, y0 = this.ny, z0 = this.nz, x1 = -1, y1 = -1, z1 = -1;
    for (let y = 0; y < this.ny; y++) for (let z = 0; z < this.nz; z++) { const row = (y * this.nz + z) * this.nx; for (let x = 0; x < this.nx; x++) if (this.data[row + x] !== 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
    return x1 < 0 ? null : [x0, y0, z0, x1 + 1, y1 + 1, z1 + 1];
  }
}

/**
 * The same shape at half the detail: each 2 x 2 x 2 block of voxels becomes one, in the colour most of them had.
 * Of the blocks with a single voxel in them only one in three is kept: a dot grows to several times its size
 * when it becomes a whole block, so keeping them all would cover a speckled thing in its speckles.
 * A block with lights in it stays a light.
 */
export function coarser(g: VoxGrid): VoxGrid {
  const nx = Math.ceil(g.nx / 2), ny = Math.ceil(g.ny / 2), nz = Math.ceil(g.nz / 2), kinds = palette.kind;
  const out = new VoxGrid(nx, ny, nz, g.size * 2, {name: g.name, chunk: g.chunk, collide: g.collide});
  const seen = new Uint16Array(8), votes = new Uint8Array(8);
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    let n = 0, filled = 0, lamps = 0, lamp = 0;
    for (let k = 0; k < 8; k++) {
      const c = g.get(x * 2 + (k & 1), y * 2 + (k >> 1 & 1), z * 2 + (k >> 2));
      if (!c) continue;
      filled++;
      if (kinds[c] === GLOW) { lamps++; lamp = c; }
      let i = 0;
      while (i < n && seen[i] !== c) i++;
      if (i === n) { seen[n++] = c; votes[i] = 0; }
      votes[i]++;
    }
    if (!filled || (filled === 1 && hash3(x, y, z, 5) > 0.33)) continue;
    let best = 0;
    for (let i = 1; i < n; i++) if (votes[i] > votes[best]) best = i;
    out.data[(y * nz + z) * nx + x] = lamps >= 2 ? lamp : seen[best];
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Meshing

const AO_LEVEL = [0.52, 0.7, 0.86, 1];
// A little fixed shading per face direction keeps flat-lit interiors readable: +x -x +y -y +z -z
const FACE_SHADE = [0.88, 0.84, 1, 0.66, 0.94, 0.9];

class Buffers {
  pos: number[] = []; col: number[] = []; nor: number[] = []; idx: number[] = []; vox: number[] = [];
  count = 0;
  geometry(): THREE.BufferGeometry | null {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor), 3, true));
    // Voxel coordinates of each corner (w = 0 marks "made of voxels"), so the shader can tell one cube from the next.
    g.setAttribute('voxel', new THREE.BufferAttribute(new Int16Array(this.vox), 4));
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
export interface MeshedGeometry { opaque: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null; glass: THREE.BufferGeometry | null; }

/**
 * Greedy-mesh the region [x0,x1) x [y0,y1) x [z0,z1) of a grid. Positions are in metres relative
 * to (ox, oy, oz) voxels (use this to put a model's pivot at its feet).
 */
export function meshRegion(g: VoxGrid, x0 = 0, y0 = 0, z0 = 0, x1 = g.nx, y1 = g.ny, z1 = g.nz, ox = 0, oy = 0, oz = 0): MeshedGeometry {
  const {data, nx, ny, nz, size} = g, kinds = palette.kind, rgb = palette.rgb;
  const out = [new Buffers(), new Buffers(), new Buffers()];
  const lo = [x0, y0, z0], hi = [x1, y1, z1], dims = [nx, ny, nz], off = [ox, oy, oz];
  const occ = (x: number, y: number, z: number): number => {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return 0;
    const c = data[(y * nz + z) * nx + x];
    return c !== 0 && kinds[c] !== GLASS ? 1 : 0;
  };
  const p = [0, 0, 0], q = [0, 0, 0];
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3, U = hi[u] - lo[u], V = hi[v] - lo[v];
    if (U <= 0 || V <= 0) continue;
    const mask = new Int32Array(U * V);
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1, face = d * 2 + s, shade = FACE_SHADE[face];
      for (let i = lo[d]; i < hi[d]; i++) {
        let any = false, n = 0;
        p[d] = i; q[d] = i + side;
        const neighbourInside = q[d] >= 0 && q[d] < dims[d];
        for (let b = lo[v]; b < hi[v]; b++) {
          p[v] = b; q[v] = b;
          for (let a = lo[u]; a < hi[u]; a++, n++) {
            p[u] = a; q[u] = a;
            const c = data[(p[1] * nz + p[2]) * nx + p[0]];
            if (c === 0) { mask[n] = 0; continue; }
            const kind = kinds[c];
            const nb = neighbourInside ? data[(q[1] * nz + q[2]) * nx + q[0]] : 0;
            if (nb !== 0 && (kinds[nb] !== GLASS || kind === GLASS)) { mask[n] = 0; continue; }
            let ao = 0xff;
            if (kind === OPAQUE) {
              ao = 0;
              for (let k = 0; k < 4; k++) {
                const du = k === 0 || k === 3 ? -1 : 1, dv = k < 2 ? -1 : 1;
                q[u] = a + du; const s1 = occ(q[0], q[1], q[2]);
                q[v] = b + dv; const cn = occ(q[0], q[1], q[2]);
                q[u] = a; const s2 = occ(q[0], q[1], q[2]);
                q[v] = b;
                ao |= (s1 && s2 ? 0 : 3 - s1 - s2 - cn) << (k * 2);
              }
            }
            mask[n] = c | (ao << 16);
            any = true;
          }
        }
        if (!any) continue;
        const plane = (i + (side > 0 ? 1 : 0) - off[d]) * size;
        for (let b = 0; b < V; b++) for (let a = 0; a < U;) {
          const key = mask[b * U + a];
          if (key === 0) { a++; continue; }
          let w = 1; while (a + w < U && mask[b * U + a + w] === key) w++;
          let h = 1;
          grow: for (; b + h < V; h++) for (let k = 0; k < w; k++) if (mask[(b + h) * U + a + k] !== key) break grow;
          for (let hb = 0; hb < h; hb++) mask.fill(0, (b + hb) * U + a, (b + hb) * U + a + w);
          const c = key & 0xffff, ao = (key >>> 16) & 0xff, kind = kinds[c], buf = out[kind];
          const r = rgb[c * 3], gg = rgb[c * 3 + 1], bb = rgb[c * 3 + 2];
          const u0 = (lo[u] + a - off[u]) * size, u1 = (lo[u] + a + w - off[u]) * size, v0 = (lo[v] + b - off[v]) * size, v1 = (lo[v] + b + h - off[v]) * size;
          const a0 = ao & 3, a1 = (ao >> 2) & 3, a2 = (ao >> 4) & 3, a3 = (ao >> 6) & 3;
          // corner order: (u0,v0) (u1,v0) (u1,v1) (u0,v1); reversed for the back side
          const cu = side > 0 ? [u0, u1, u1, u0] : [u0, u0, u1, u1];
          const cv = side > 0 ? [v0, v0, v1, v1] : [v0, v1, v1, v0];
          const gu0 = lo[u] + a, gu1 = gu0 + w, gv0 = lo[v] + b, gv1 = gv0 + h, gd = i + (side > 0 ? 1 : 0);
          const gu = side > 0 ? [gu0, gu1, gu1, gu0] : [gu0, gu0, gu1, gu1];
          const gv = side > 0 ? [gv0, gv0, gv1, gv1] : [gv0, gv1, gv1, gv0];
          const ca = side > 0 ? [a0, a1, a2, a3] : [a0, a3, a2, a1];
          const base = buf.count;
          for (let k = 0; k < 4; k++) {
            const vert = [0, 0, 0]; vert[d] = plane; vert[u] = cu[k]; vert[v] = cv[k];
            buf.pos.push(vert[0], vert[1], vert[2]);
            vert[d] = gd; vert[u] = gu[k]; vert[v] = gv[k];
            buf.vox.push(vert[0], vert[1], vert[2], 0);
            const light = kind === OPAQUE ? AO_LEVEL[ca[k]] * shade : 1;
            buf.col.push(r * light, gg * light, bb * light);
            buf.nor.push(d === 0 ? side * 127 : 0, d === 1 ? side * 127 : 0, d === 2 ? side * 127 : 0);
          }
          if (kind === OPAQUE && a0 + a2 > a1 + a3) buf.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          else buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          buf.count += 4;
          a += w;
        }
      }
    }
  }
  return {opaque: out[0].geometry(), glow: out[1].geometry(), glass: out[2].geometry()};
}

/** Mesh a whole small grid as one model whose pivot is the centre of its footprint at y = 0. */
export function meshModel(g: VoxGrid, pivot: 'feet' | 'corner' = 'feet'): MeshedGeometry {
  // only the part of the grid that holds anything is walked: most model grids are mostly air
  const b = g.bounds();
  if (!b) return {opaque: null, glow: null, glass: null};
  return pivot === 'feet' ? meshRegion(g, b[0], b[1], b[2], b[3], b[4], b[5], g.nx / 2, 0, g.nz / 2) : meshRegion(g, b[0], b[1], b[2], b[3], b[4], b[5]);
}
