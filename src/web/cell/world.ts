// The cell: its skin, every organelle, the crowd adrift in the cytoplasm, the skeleton, the rail the
// submarine rides, and the toys: sugar to toss and a sonar ping, which make the organelles show what they do.
import * as THREE from 'three';
import {GridView, model, modelOf, instance, coarseOf, meshesFrom, withLook, idMaterial, tagIds, materials, shared, type Model, type Quality} from '../engine/gfx.ts';
import {rng} from '../engine/vox.ts';
import * as M from './models.ts';
import {Sparks, blocks, RIBOSOME, BUBBLE, PROTEIN} from './fx.ts';
import {Life} from './life.ts';
import {Show} from './show.ts';
import type {KindId} from './catalog.ts';

export type Tool = 'sugar' | 'ping';

export interface Organelle {
  /** 1..255: what the id pass writes for it. */
  id: number;
  kind: KindId;
  group: THREE.Group;
  /** The same model at three levels of detail (fine, half, quarter), and the one showing now. */
  levels: THREE.Group[]; level: number;
  /** Where to aim: the middle of the model, in the world. Updated every frame. */
  centre: THREE.Vector3;
  radius: number;
  /** A moment worth extra points in a photo, while it lasts. */
  special?: string;
  /** Scenery off in the distance: left out on the lowest detail setting. */
  far?: boolean;
  /** Has a part in a set piece (show.ts), which moves it about: the cell's everyday goings-on leave it alone. */
  staged?: boolean;
  /** The moment it is always in the middle of, if any (one mitochondrion is forever dividing). */
  idle?: string;
  model: Model;
  rest: THREE.Vector3; bob: number; phase: number; spin: number; rock: number; restRoll: number; size: number;
  animate?: (t: number, o: Organelle) => void;
  /** Seconds of reaction left, sugars eaten so far, and a shake that dies away. */
  excite: number; fed: number; jolt: number;
  /** Its own clock: runs fast while it is excited. */
  time: number;
  emit: number;
}

/** How each part answers the right toy: the label a photo earns, and the sparks it throws off. */
interface Reaction { tool: Tool; action: string; big?: string; colours: number[]; rate: number; speed: number; life: number; size: number; lift?: number; hurry?: number; whirl?: number; }
export const REACTIONS: Record<KindId, Reaction> = {
  mito: {tool: 'sugar', action: 'Burning sugar for energy!', big: 'Supercharged!', colours: [0xffe36a, 0xfff6c8, 0xffb347], rate: 34, speed: 11, life: 1, size: 0.42},
  lysosome: {tool: 'sugar', action: 'Gulp! Breaking it down!', big: 'Super recycler!', colours: [0xc8ff6a, 0xf2ff9a], rate: 16, speed: 4, life: 1.2, size: 0.4, whirl: 5},
  vacuole: {tool: 'sugar', action: 'Storing a snack!', big: 'Storage is full!', colours: [0xbfe8ff, 0xffffff], rate: 9, speed: 1.2, life: 1.8, size: 0.38, lift: 5},
  nucleus: {tool: 'ping', action: 'Sending out instructions!', colours: [0xd9bcff, 0xff8ad0], rate: 60, speed: 6, life: 1.7, size: 0.5},
  rougher: {tool: 'ping', action: 'Building proteins!', colours: [0xa9c4ff, 0xffffff, 0xff8aa8], rate: 44, speed: 3, life: 1.2, size: 0.36},
  smoother: {tool: 'ping', action: 'Making fats!', colours: [0xffe08a, 0xfff3c0], rate: 18, speed: 1.5, life: 1.9, size: 0.5, lift: 3},
  golgi: {tool: 'ping', action: 'Shipping packages!', colours: [0xffd95a, 0xfff0a8], rate: 12, speed: 6, life: 1.6, size: 0.85},
  centriole: {tool: 'ping', action: 'Spinning up!', colours: [0xff8ac6, 0xffd0e4], rate: 30, speed: 13, life: 0.8, size: 0.34, whirl: 9},
  motor: {tool: 'ping', action: 'Rush delivery!', colours: [0xff9fd6, 0xffffff], rate: 14, speed: 2, life: 0.9, size: 0.34, hurry: 5},
  ribosome: {tool: 'ping', action: 'Building a protein!', colours: [0xfff3d6, 0xd9a86c], rate: 14, speed: 2.5, life: 1.3, size: 0.34, lift: 2},
  membrane: {tool: 'ping', action: 'Letting something in!', colours: [0xfbe6ad], rate: 10, speed: 3, life: 1, size: 0.4},
};

export interface CellEvent {
  /** react: the right toy. shrug: sugar bounced off something that does not eat. splash: sugar hit the skin. signal: a message from outside reached the nucleus. */
  type: 'react' | 'shrug' | 'splash' | 'signal';
  tool?: Tool;
  organelle?: Organelle;
}

export const MEMBRANE_R = 165;
/** Where the camera sits in the submarine, from the submarine's pivot. */
export const EYE = new THREE.Vector3(0, 1.75, -1.12);

// The rail. It comes in through the skin and dips under the first organelles, swings up and in close to
// the nucleus where its cut-away side shows (the nucleus stays on the left all the way round), drops low
// along the far side, then climbs over the top for a view of everything and leaves through a second gate.
const RAIL: [number, number, number][] = [
  [-226, 15, 80], [-184, 12, 73], [-150, 9, 68], [-118, 3, 75], [-84, -7, 93], [-44, -16, 97], [2, -10, 107], [47, 3, 91],
  [75, 15, 54], [84, 25, 9], [67, 31, -32], [49, 22, -70], [12, 4, -97], [-34, -13, -90], [-77, -10, -66], [-103, 2, -26],
  [-98, 22, 16], [-70, 46, 42], [-28, 64, 36], [16, 76, 10], [52, 96, -18], [84, 124, -44], [104, 146, -60],
];
/** Stations by rail point, for the trip's captions and progress bar. */
export const STOPS = {gate: 2, cytoplasm: 3, mito: 4, smooth: 5, vacuole: 6, rough: 7, nucleus: 9, centriole: 11, golgi: 12, lysosome: 13, motor: 14, climb: 16, overlook: 18, exit: 20};

const UP = new THREE.Vector3(0, 1, 0);

/** A few hundred points on a model's surface (metres from its pivot): where its sparks come from. */
const surfaces = new WeakMap<Model, Float32Array>();
function surfaceOf(m: Model): Float32Array {
  let s = surfaces.get(m);
  if (!s) {
    const g = m.grid, r = rng(g.nx * 31 + g.ny * 17 + g.nz), out: number[] = [];
    for (let tries = 0; tries < 80000 && out.length < 3 * 180; tries++) {
      const x = Math.floor(r() * g.nx), y = Math.floor(r() * g.ny), z = Math.floor(r() * g.nz);
      if (!g.get(x, y, z)) continue;
      if (g.get(x + 1, y, z) && g.get(x - 1, y, z) && g.get(x, y + 1, z) && g.get(x, y - 1, z) && g.get(x, y, z + 1) && g.get(x, y, z - 1)) continue;
      out.push((x + 0.5 - g.nx / 2) * g.size, (y + 0.5 - g.ny / 2) * g.size, (z + 0.5 - g.nz / 2) * g.size);
    }
    surfaces.set(m, s = new Float32Array(out));
  }
  return s;
}

interface Sugar { mesh: THREE.Group; v: THREE.Vector3; life: number; }
interface Ping { from: THREE.Vector3; t: number; done: Set<number>; }

export class Cell {
  root = new THREE.Group();
  organelles: Organelle[] = [];
  curve = new THREE.CatmullRomCurve3(RAIL.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  length = 0;
  /** Where the ride ends, as a fraction of the rail. */
  endU = 1;
  sub = new THREE.Group();
  sparks = new Sparks();
  /** Where the camera is: things far from it skip their sparks. */
  eye = new THREE.Vector3();
  /** How many screen pixels one metre covers at a distance of one metre: main.ts keeps it up to date. */
  lens = 600;
  /** Draw far-off things coarser sooner (slower machines), and a level every organelle is held at (photos), if any. */
  private coarse = 1; private held: number | null = null;
  /** The microtubules (each a bent line of points), the middles of the gates in the skin, and points along the rail. */
  tubes: THREE.Vector3[][] = []; gates: THREE.Vector3[] = []; rail: THREE.Vector3[] = [];
  private life: Life | null = null;
  /** The skeleton's mesh and the last piece of each microtubule, which grows and falls apart again. */
  bones: THREE.InstancedMesh | null = null;
  tips: {index: number; a: THREE.Vector3; b: THREE.Vector3; thick: number}[] = [];
  private paces: number[] = [];
  /** The set pieces along the ride, the organelles with parts in them, and how many of the microtubules fan out from the centrioles. */
  show: Show | null = null;
  cast: {chaser: Organelle; divider: Organelle; twins: Organelle[]} | null = null;
  aster = 0;
  /** Told about every reaction, so the ride can cheer. */
  onEvent: ((e: CellEvent) => void) | null = null;
  private propeller = new THREE.Group();
  private marks: number[] = [];
  private t = 0;
  private crowds: {mesh: THREE.InstancedMesh; full: number}[] = [];
  private sugars: Sugar[] = [];
  private pings: Ping[] = [];
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private d = new THREE.Vector3();
  triangles = 0;

  /** Fraction along the rail at rail point `i` (may be fractional). */
  uAt(i: number): number {
    const k = Math.max(0, Math.min(this.marks.length - 1, i)), a = Math.floor(k), b = Math.min(this.marks.length - 1, a + 1);
    return this.marks[a] + (this.marks[b] - this.marks[a]) * (k - a);
  }
  /** The rail point (may be fractional) at fraction `u` of the rail: the opposite of uAt. */
  pointAt(u: number): number {
    const marks = this.marks;
    let i = 0;
    while (i < marks.length - 2 && marks[i + 1] < u) i++;
    return i + Math.max(0, Math.min(1, (u - marks[i]) / Math.max(1e-6, marks[i + 1] - marks[i])));
  }
  /** How fast the submarine likes to go here: it eases off where there is a lot to see and hurries through open water. */
  pace(u: number): number {
    const n = this.paces.length - 1;
    if (n < 1) return 1;
    const k = Math.max(0, Math.min(1, u)) * n, i = Math.floor(k), j = Math.min(n, i + 1);
    return this.paces[i] + (this.paces[j] - this.paces[i]) * (k - i);
  }
  private setPaces(): void {
    const raw: number[] = [], p = new THREE.Vector3(), at = new THREE.Vector3();
    this.root.updateMatrixWorld(true);
    for (let i = 0; i <= 200; i++) {
      this.curve.getPointAt(i / 200, p);
      let busy = 0;
      for (const o of this.organelles) {
        if (o.kind === 'motor') { busy += Math.max(0, 1 - p.distanceTo(o.group.getWorldPosition(at)) / 34); continue; }
        const gap = Math.max(0, p.distanceTo(o.rest) - o.radius);
        busy += o.kind === 'nucleus' ? 2.4 * Math.max(0, 1 - gap / 66) : Math.max(0, 1 - gap / 30);
      }
      raw.push(busy);
    }
    const smooth = raw.map((_, i) => { let sum = 0, n = 0; for (let k = -7; k <= 7; k++) { const v = raw[i + k]; if (v !== undefined) { sum += v; n++; } } return sum / n; });
    // quietest stretch: a third faster than cruising; busiest: a quarter slower
    const inside = smooth.filter((_, i) => this.curve.getPointAt(i / 200, p).length() < MEMBRANE_R - 10), lo = Math.min(...inside), hi = Math.max(...inside);
    for (const v of smooth) this.paces.push(1.32 - 0.58 * Math.max(0, Math.min(1, (v - lo) / Math.max(0.01, hi - lo))));
  }
  /** Position and heading on the rail. */
  frame(u: number, position: THREE.Vector3, forward: THREE.Vector3, right?: THREE.Vector3): void {
    u = Math.max(0, Math.min(1, u));
    this.curve.getPointAt(u, position); this.curve.getTangentAt(u, forward);
    right?.crossVectors(forward, UP).normalize();
  }
  /** A spot beside rail point `i`: `side` metres to the right (negative: toward the nucleus), `up`, and `ahead` along the rail. */
  beside(i: number, side: number, up: number, ahead = 0): THREE.Vector3 {
    const p = new THREE.Vector3(), f = new THREE.Vector3(), r = new THREE.Vector3();
    this.frame(this.uAt(i), p, f, r);
    return p.addScaledVector(r, side).addScaledVector(f, ahead).add(new THREE.Vector3(0, up, 0));
  }

  private add(kind: KindId, m: Model, at: THREE.Vector3, o: {face?: THREE.Vector3; yaw?: number; tilt?: number; roll?: number; bob?: number; spin?: number; rock?: number; special?: string; parent?: THREE.Object3D; scale?: number; animate?: Organelle['animate']} = {}): Organelle {
    const group = new THREE.Group(), id = this.organelles.length + 1, levels = [instance(m), ...coarseOf(m).map(meshesFrom)];
    // only the level in use hangs in the scene: the others cost nothing until they are wanted
    group.add(levels[0]);
    group.position.copy(at);
    let yaw = o.yaw ?? 0;
    if (o.face) yaw += Math.atan2(o.face.x - at.x, o.face.z - at.z);
    group.rotation.set(o.tilt ?? 0, yaw, o.roll ?? 0, 'YXZ');
    if (o.scale) group.scale.setScalar(o.scale);
    const tag = idMaterial(id);
    for (const level of levels) tagIds(level, tag);
    (o.parent ?? this.root).add(group);
    const organelle: Organelle = {
      id, kind, group, levels, level: 0, model: m, centre: at.clone(), radius: m.radius * (o.scale ?? 1), special: o.special, idle: o.special, size: o.scale ?? 1,
      rest: at.clone(), bob: o.bob ?? 0.5, phase: id * 1.7, spin: o.spin ?? 0, rock: o.rock ?? 0, restRoll: o.roll ?? 0, animate: o.animate,
      excite: 0, fed: 0, jolt: 0, time: id * 3.1, emit: 0,
    };
    this.organelles.push(organelle);
    this.triangles += m.triangles;
    return organelle;
  }

  async build(progress: (done: number, label: string) => void): Promise<void> {
    const tick = async (p: number, label: string) => { progress(p, label); await new Promise(r => setTimeout(r)); };
    const curve = this.curve, n = RAIL.length;
    curve.arcLengthDivisions = (n - 1) * 60;
    const lengths = curve.getLengths();
    this.length = lengths[lengths.length - 1];
    for (let i = 0; i < n; i++) this.marks.push(lengths[i * 60] / this.length);
    this.endU = this.uAt(n - 2.35);

    // --- the skin, with a gate where the rail crosses it on the way in and on the way out
    await tick(0.02, 'Growing a cell membrane');
    const crossings: [number, number, number][] = [], p = new THREE.Vector3();
    let inside = false;
    for (let i = 0; i <= 4000; i++) {
      curve.getPointAt(i / 4000, p);
      const now = p.length() < MEMBRANE_R;
      if (now !== inside) { inside = now; const d = p.clone().normalize(); crossings.push([d.x, d.y, d.z]); this.gates.push(d.clone().multiplyScalar(MEMBRANE_R)); }
    }
    for (let i = 0; i <= 400; i++) this.rail.push(curve.getPointAt(i / 400));
    for (let i = 0; i < crossings.length; i++) {
      const gate = await new GridView(M.membrane(2.5, MEMBRANE_R, crossings, 46, i)).build();
      this.root.add(gate.group); this.triangles += gate.triangles;
    }
    const skin = await new GridView(M.membrane(6, MEMBRANE_R, crossings, 46)).build(d => progress(0.05 + d * 0.17, 'Growing a cell membrane'));
    skin.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.material === materials.opaque) m.material = materials.smooth; });
    this.root.add(skin.group); this.triangles += skin.triangles;

    // --- the nucleus and the rough ER wrapped round it
    await tick(0.24, 'Folding DNA into the nucleus');
    const origin = new THREE.Vector3();
    this.add('nucleus', model('nucleus', M.nucleus), origin, {bob: 0});
    await tick(0.34, 'Stacking the rough ER');
    this.add('rougher', model('rough-er-wrap', () => M.erStack({S: 1, r0: 35, n: 4, gap: 5, span: 2.1, height: 20, rough: true, seed: 3})), origin, {bob: 0});
    const roughStack = (seed: number) => model(`rough-er-${seed}`, () => M.erStack({S: 0.4, r0: 5.4, n: 4, gap: 2.7, span: 3.6, height: 7.8, rough: true, seed}));

    // --- everything that floats, placed beside the rail
    await tick(0.42, 'Charging the mitochondria');
    const mito = model('mitochondrion', () => M.mitochondrion()), S = STOPS;
    const railAt = (i: number) => this.beside(i, 0, 0);
    const floatMito = (i: number, side: number, up: number, ahead: number, roll: number) => this.add('mito', mito, this.beside(i, side, up, ahead), {face: railAt(i + ahead / 45), tilt: 0.38, roll, rock: 0.05});
    floatMito(S.cytoplasm, 22, -4, 6, 0.2);
    floatMito(S.mito, -21, 6, 4, -0.35);
    floatMito(S.smooth, -25, -10, 12, 0.5);
    floatMito(S.rough + 1, 27, -8, 14, -0.2);
    floatMito(S.motor + 1, 21, -7, 0, 0.3);
    floatMito(S.climb, -21, 0, 14, -0.5);
    floatMito(S.overlook + 1, 24, -4, 0, 0.15);
    this.add('mito', model('mitochondrion-dividing', () => M.mitochondrion(true)), this.beside(S.motor, -23, 5, 4), {
      face: railAt(S.motor), tilt: 0.2, special: 'Splitting in two!', animate: (t, o) => { o.group.scale.set(1 + 0.07 * Math.sin(t * 2.4), 1 - 0.04 * Math.sin(t * 2.4), 1 - 0.04 * Math.sin(t * 2.4)); },
    });

    await tick(0.5, 'Untangling the smooth ER');
    this.add('smoother', model('smooth-er-1', () => M.smoothER(11)), this.beside(S.smooth, 31, 2, 0), {yaw: 0.4, bob: 0.3});
    this.add('smoother', model('smooth-er-2', () => M.smoothER(23)), this.beside(S.smooth, 35, -15, 32), {yaw: 1.3, bob: 0.3});
    this.add('smoother', model('smooth-er-3', () => M.smoothER(37)), this.beside(S.motor + 1, -29, 9, 6), {yaw: 2.2, bob: 0.3});

    await tick(0.58, 'Blowing vacuoles');
    const vac = (R: number, seed: number) => model(`vacuole-${R}-${seed}`, () => M.vacuole(R, seed));
    this.add('vacuole', vac(13, 1), this.beside(S.vacuole, -20, 8, 0), {spin: 0.07, bob: 0.9});
    this.add('vacuole', vac(10, 2), this.beside(S.vacuole, 21, -8, 14), {spin: -0.09, bob: 0.9});
    this.add('vacuole', vac(11, 3), this.beside(S.vacuole, -27, -13, 28), {spin: 0.06, bob: 0.9});
    this.add('vacuole', vac(10, 4), this.beside(S.rough + 1, 21, 11, -4), {spin: -0.08, bob: 0.9});
    this.add('vacuole', vac(12, 5), this.beside(S.climb, 20, 6, 22), {spin: 0.07, bob: 0.9});

    this.add('rougher', roughStack(5), this.beside(S.rough, 26, 6, 4), {face: railAt(S.rough), yaw: Math.PI, tilt: -0.6, bob: 0.3});
    this.add('rougher', roughStack(8), this.beside(S.motor + 1, 32, 10, 22), {face: railAt(S.motor + 1.5), yaw: Math.PI, tilt: -0.6, bob: 0.3});

    await tick(0.66, 'Packing the Golgi');
    this.add('centriole', model('centrioles', M.centrioles), this.beside(S.centriole, -22, 5, 0), {yaw: 0.6, tilt: 0.25, spin: 0.05, bob: 0.4});
    const golgi = model('golgi', M.golgi);
    this.add('golgi', golgi, this.beside(S.golgi, -33, -2, 0), {face: railAt(S.golgi), tilt: 0.16, bob: 0.3});
    const shipping = this.add('golgi', golgi, this.beside(S.motor, 29, -5, 12), {
      face: railAt(S.motor + 0.2), tilt: 0.16, roll: 0.1, bob: 0.3, special: 'Shipping a package!',
      animate: (t, o) => { const k = (t * 0.3) % 1, v = o.group.userData.parcel as THREE.Object3D; v.position.set(13.5 + k * 9, 6 + k * 7, 1.5); v.scale.setScalar(Math.min(1, k * 4) * (1.2 - 0.3 * k)); },
    });
    const parcel = instance(model('vesicle', M.vesicle));
    tagIds(parcel, idMaterial(shipping.id));
    shipping.group.add(parcel); shipping.group.userData.parcel = parcel;

    await tick(0.72, 'Waking the lysosomes');
    const lyso = (seed: number) => model(`lysosome-${seed}`, () => M.lysosome(seed));
    this.add('lysosome', lyso(1), this.beside(S.centriole, 18, -6, 6), {spin: 0.12, bob: 0.8});
    this.add('lysosome', model('lysosome-digesting', () => M.lysosome(2, true)), this.beside(S.lysosome, 16, 4, 0), {
      face: railAt(S.lysosome), yaw: Math.PI / 2, bob: 0.8, special: 'Recycling an old part!', animate: (t, o) => { o.group.scale.setScalar(1 + 0.06 * Math.max(0, Math.sin(t * 5))); },
    });
    this.add('lysosome', lyso(3), this.beside(S.lysosome, 25, -8, 13), {spin: -0.1, bob: 0.8});
    this.add('lysosome', lyso(4), this.beside(S.lysosome, -18, -9, 6), {spin: 0.14, bob: 0.8});
    this.add('lysosome', lyso(5), this.beside(S.motor + 1, -16, -8, 26), {spin: -0.12, bob: 0.8});
    this.add('lysosome', lyso(6), this.beside(S.vacuole + 2, 15, -9, 20), {spin: 0.1, bob: 0.8});

    // --- bonus finds
    await tick(0.78, 'Sprinkling ribosomes');
    const ribo = model('ribosomes', M.ribosomes);
    this.add('ribosome', ribo, this.beside(S.cytoplasm, -14, 4, 0), {face: railAt(S.cytoplasm), yaw: 0.3, rock: 0.1});
    this.add('ribosome', ribo, this.beside(S.mito, 16, -6, 10), {face: railAt(S.mito), yaw: -0.4, rock: 0.1});
    this.add('ribosome', ribo, this.beside(S.nucleus, 15, 2, 10), {face: railAt(S.nucleus), yaw: 0.2, rock: 0.1});
    this.add('ribosome', ribo, this.beside(S.climb + 1, 14, -3, 0), {face: railAt(S.climb + 1), yaw: -0.3, rock: 0.1});

    // motor proteins hauling cargo along tracks that run beside the rail
    this.walker(S.motor, 13, 11, 14, 0.3);
    this.walker(S.overlook - 0.6, -15, -9, 10, 0.75);

    // --- the rest of the cell: more of everything, off in the distance, so the far side is not empty water
    await tick(0.81, 'Filling the far side of the cell');
    const fr = rng(404), spot = new THREE.Vector3();
    const distant = (kind: KindId, m: Model, o: Parameters<Cell['add']>[3] = {}): void => {
      for (let tries = 0; tries < 500; tries++) {
        spot.set(fr() * 2 - 1, (fr() * 2 - 1) * 0.8, fr() * 2 - 1);
        if (spot.lengthSq() > 1 || spot.lengthSq() < 0.01) continue;
        spot.normalize().multiplyScalar(72 + fr() * 66);
        if (this.rail.some(q => q.distanceToSquared(spot) < 40 * 40) || this.gates.some(q => q.distanceTo(spot) < 52)) continue;
        if (this.organelles.some(q => q.kind !== 'motor' && q.rest.distanceTo(spot) < q.radius + m.radius + 9)) continue;
        this.add(kind, m, spot.clone(), {yaw: fr() * 6.28, tilt: (fr() - 0.5) * 1.3, roll: (fr() - 0.5) * 0.8, ...o}).far = true;
        return;
      }
    };
    for (let i = 0; i < 6; i++) distant('mito', mito, {rock: 0.05});
    distant('vacuole', vac(11, 3), {spin: 0.06, bob: 0.9}); distant('vacuole', vac(10, 2), {spin: -0.07, bob: 0.9});
    distant('lysosome', lyso(3), {spin: 0.1, bob: 0.8}); distant('lysosome', lyso(4), {spin: -0.12, bob: 0.8}); distant('lysosome', lyso(5), {spin: 0.11, bob: 0.8});
    distant('smoother', model('smooth-er-2', () => M.smoothER(23)), {bob: 0.3});
    distant('rougher', roughStack(8), {bob: 0.3}); distant('rougher', roughStack(5), {bob: 0.3});
    distant('golgi', golgi, {bob: 0.3});
    // --- the cast of the set pieces (show.ts): a lysosome that gives chase, and the two mitochondria the dividing one becomes
    const divider = this.organelles.find(o => o.idle === 'Splitting in two!')!, chaser = this.add('lysosome', lyso(4), this.beside(7.5, 34, -10), {spin: 0.12, bob: 0.8});
    const twins = [-1, 1].map(way => {
      const twin = this.add('mito', mito, divider.rest.clone().addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(divider.group.quaternion), way * 10.5), {scale: 0.82});
      twin.group.quaternion.copy(divider.group.quaternion);
      twin.group.visible = false;
      return twin;
    });
    for (const o of [chaser, ...twins]) o.staged = true;
    this.cast = {chaser, divider, twins};
    this.setPaces();

    await tick(0.84, 'Stringing the cytoskeleton');
    this.skeleton();
    this.shafts();
    await tick(0.88, 'Crowding the cytoplasm');
    this.crowd();
    this.root.add(this.sparks.mesh);

    // --- the submarine, and the sugar it can toss
    await tick(0.94, 'Polishing the submarine');
    const hull = instance(model('submarine', M.submarine));
    this.sub.add(hull);
    this.propeller.add(instance(model('propeller', M.propeller)));
    this.propeller.position.set(0, 0, 25.5 * 0.14);
    this.sub.add(this.propeller);
    this.root.add(this.sub);
    const sugar = model('sugar', M.sugar);
    for (let i = 0; i < 8; i++) { const mesh = instance(sugar); mesh.visible = false; this.root.add(mesh); this.sugars.push({mesh, v: new THREE.Vector3(), life: 0}); }
    this.root.updateMatrixWorld(true);
    this.update(0);
    await tick(0.97, 'Switching the cell on');
    this.life = new Life(this);
    this.show = new Show(this);
    this.update(0);
    await tick(1, 'Ready');
  }

  /** A motor protein walking a length of microtubule beside rail point `i`. */
  private walker(i: number, side: number, up: number, ahead: number, start: number): void {
    const trackAt = this.beside(i, side, up, ahead), heading = new THREE.Vector3(), tmp = new THREE.Vector3();
    this.frame(this.uAt(i) + ahead / this.length, tmp, heading);
    const track = instance(model('microtubule', M.microtubule));
    track.position.copy(trackAt); track.rotation.y = Math.atan2(-heading.z, heading.x);
    this.root.add(track);
    const walker = this.add('motor', model('cargo', M.cargo), new THREE.Vector3(0, 11.2, 0), {
      parent: track, bob: 0, animate: (t, o) => {
        const k = (t * 0.022 + start) % 1, step = t * 2.6;
        o.group.position.set(-44 + k * 88, 11.2 + Math.abs(Math.sin(step)) * 0.5, 0);
        const feet = o.group.userData.feet as THREE.Object3D[];
        feet[0].position.set(Math.sin(step) * 1.5, -9.4 + Math.max(0, Math.cos(step)) * 1.1, -1.4);
        feet[1].position.set(-Math.sin(step) * 1.5, -9.4 + Math.max(0, -Math.cos(step)) * 1.1, 1.4);
      },
    });
    const legs = instance(model('motor-legs', M.motorLegs));
    legs.position.y = -6.2;
    const feet = [instance(model('motor-foot', M.motorFoot)), instance(model('motor-foot', M.motorFoot))];
    feet.forEach(f => { f.rotation.y = Math.PI / 2; });
    for (const part of [legs, ...feet]) { tagIds(part, idMaterial(walker.id)); walker.group.add(part); }
    walker.group.userData.feet = feet;
    walker.radius = 5.5;
    walker.time = 0;
  }

  /**
   * The cell's skeleton. Microtubules arc out from the centrioles to the skin, kept clear of the rail and
   * the organelles; a web of thinner fibres lines the inside of the skin.
   */
  private skeleton(): void {
    const from = this.organelles.find(o => o.kind === 'centriole')!.rest, r = rng(71);
    const rail: THREE.Vector3[] = [];
    for (let i = 0; i <= 320; i++) rail.push(this.curve.getPointAt(i / 320));
    const solid = this.organelles.filter(o => o.kind !== 'centriole' && o.kind !== 'motor');
    const seg = new THREE.Line3(), near = new THREE.Vector3(), zero = new THREE.Vector3();
    // lines of sight: from the rail to everything worth a photo that is close to it
    const sights: THREE.Vector3[] = [];
    for (const o of solid) {
      const reach = o.kind === 'nucleus' ? 120 : 62, every = o.kind === 'nucleus' ? 5 : 3;
      rail.forEach((q, i) => {
        if (i % every || q.distanceTo(o.rest) > reach || q.length() > MEMBRANE_R) return;
        const steps = Math.ceil(q.distanceTo(o.rest) / 5);
        for (let k = 1; k < steps; k++) sights.push(q.clone().lerp(o.rest, k / steps));
      });
    }
    const clear = (a: THREE.Vector3, b: THREE.Vector3, gap: number, open = true): boolean => {
      seg.set(a, b);
      if (seg.closestPointToPoint(zero, true, near).length() < 34) return false;
      if (rail.some(q => seg.closestPointToPoint(q, true, near).distanceTo(q) < gap)) return false;
      if (solid.some(o => seg.closestPointToPoint(o.rest, true, near).distanceTo(o.rest) < o.radius * 0.85 + 1)) return false;
      return !open || !sights.some(q => seg.closestPointToPoint(q, true, near).distanceToSquared(q) < 3.2 * 3.2);
    };
    const pieces: {a: THREE.Vector3; b: THREE.Vector3; thick: number; colour: number}[] = [];
    let tubes = 0;
    for (let tries = 0; tries < 1400 && tubes < 28; tries++) {
      const dir = new THREE.Vector3(r() * 2 - 1, (r() * 2 - 1) * 0.8, r() * 2 - 1).normalize();
      // how far to the skin this way, then a gentle bow to one side
      const along = from.dot(dir), reach = -along + Math.sqrt(Math.max(0, along * along - from.lengthSq() + (MEMBRANE_R - 5) ** 2));
      const len = reach * (0.5 + 0.5 * r()), bow = (r() - 0.5) * 0.36 * len;
      const perp = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(dir).normalize();
      const steps = Math.max(4, Math.round(len / 13)), pts: THREE.Vector3[] = [];
      for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push(from.clone().addScaledVector(dir, 11 + t * (len - 11)).addScaledVector(perp, bow * t * t)); }
      if (pts[steps].length() > MEMBRANE_R - 4) continue;
      let ok = true;
      for (let i = 0; i < steps && ok; i++) ok = clear(pts[i], pts[i + 1], 6.5);
      if (!ok) continue;
      for (let i = 0; i < steps; i++) pieces.push({a: pts[i], b: pts[i + 1], thick: 0.4, colour: i % 2 ? 0x8f9cea : 0x7c88d6});
      this.tips.push({index: pieces.length - 1, a: pts[steps - 1], b: pts[steps], thick: 0.4});
      this.tubes.push(pts);
      tubes++;
    }
    this.aster = this.tubes.length;
    // the express lane: four fibres run alongside the rail where the current sweeps the submarine up, and cargo rides them too
    for (let lane = 0; lane < 4; lane++) {
      const angle = Math.PI / 4 + lane * Math.PI / 2, pts: THREE.Vector3[] = [], p = new THREE.Vector3(), f = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
      for (let i = 0; i <= 13; i++) {
        this.frame(this.uAt(16.02 + i * 0.1), p, f, side);
        up.crossVectors(side, f);
        const out = 7.2 + (i === 0 || i === 13 ? 2.5 : 0);
        pts.push(p.clone().addScaledVector(side, Math.cos(angle) * out).addScaledVector(up, Math.sin(angle) * out));
      }
      for (let i = 1; i < pts.length; i++) pieces.push({a: pts[i - 1], b: pts[i], thick: 0.44, colour: (i + lane) % 2 ? 0x9aa6f0 : 0x8490e0});
      this.tubes.push(pts);
    }
    // the web under the skin: short fibres that follow its curve, criss-crossing in a mesh
    for (let i = 0, made = 0; i < 2600 && made < 260; i++) {
      const at = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      if (at.lengthSq() > 1 || at.lengthSq() < 0.01) continue;
      const depth = MEMBRANE_R - 7.5 - r() * r() * 12;
      at.normalize();
      const along = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(at).normalize(), span = (9 + r() * 11) / depth, sag = (r() - 0.5) * 0.5;
      const side = new THREE.Vector3().crossVectors(at, along);
      const pts = [-1.5, -0.5, 0.5, 1.5].map(k => at.clone().addScaledVector(along, Math.tan(k * span)).addScaledVector(side, sag * span * k * k).normalize().multiplyScalar(depth));
      if (!pts.every((q, k) => k === 0 || clear(pts[k - 1], q, 10, false))) continue;
      const colour = [0x8a78b8, 0x9a84c0, 0xa890c4][made % 3];
      for (let k = 1; k < pts.length; k++) pieces.push({a: pts[k - 1], b: pts[k], thick: 0.3, colour});
      made++;
    }
    const mesh = this.bones = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), withLook(new THREE.MeshLambertMaterial({color: 0xffffff}), {lit: true}), pieces.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), colour = new THREE.Color();
    pieces.forEach((s, i) => {
      d.copy(s.b).sub(s.a); const len = d.length();
      q.setFromUnitVectors(z, d.normalize());
      m.compose(s.a.clone().add(s.b).multiplyScalar(0.5), q, new THREE.Vector3(s.thick, s.thick, len + s.thick * 0.5));
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, colour.setHex(s.colour));
    });
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.triangles += pieces.length * 12;
  }

  /**
   * Soft beams of light slanting in through the skin (cool ones at the two gates). They are see-through
   * cones that only add light, brightest where you look through the most of them.
   */
  private shafts(): void {
    const r = rng(91), position: number[] = [], normal: number[] = [], uv: number[] = [], tint: number[] = [], index: number[] = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), colour = new THREE.Color(), lean = new THREE.Vector3();
    const beam = (dir: THREE.Vector3, hex: number, length: number, wide: number): void => {
      const cone = new THREE.CylinderGeometry(wide * 0.2, wide, length, 18, 1, true), base = position.length / 3;
      // tip at the skin, spreading as it comes in; it leans a little off the straight line to the middle
      lean.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5).add(dir).normalize();
      q.setFromUnitVectors(UP, lean);
      m.compose(dir.clone().multiplyScalar(MEMBRANE_R - 5).addScaledVector(lean, -length / 2), q, new THREE.Vector3(1, 1, 1));
      cone.applyMatrix4(m);
      position.push(...cone.attributes.position.array); normal.push(...cone.attributes.normal.array); uv.push(...cone.attributes.uv.array);
      colour.setHex(hex);
      for (let i = 0; i < cone.attributes.position.count; i++) tint.push(colour.r, colour.g, colour.b);
      for (const i of cone.index!.array) index.push(base + i);
    };
    for (const gate of this.gates) beam(gate.clone().normalize(), 0x9fe6ff, 120, 30);
    for (let made = 0, tries = 0; made < 7 && tries < 200; tries++) {
      const dir = new THREE.Vector3(r() * 2 - 1, 0.25 + r() * 0.75, r() * 2 - 1).normalize();
      if (this.gates.some(g => g.clone().normalize().dot(dir) > 0.8)) continue;
      beam(dir, made % 2 ? 0xffe9c0 : 0xd8e4ff, 95 + r() * 50, 22 + r() * 14);
      made++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
    g.setIndex(index);
    const material = new THREE.ShaderMaterial({
      uniforms: {uTime: shared.uTime}, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // add to the colour, leave alpha (the bloom mask) alone
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec3 tint; varying vec3 vTint; varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vAt;
        void main() { vTint = tint; vAlong = uv.y; vAt = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime; varying vec3 vTint; varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vAt;
        void main() {
          float face = abs(dot(normalize(vN), normalize(vV)));
          float drift = 0.78 + 0.22 * sin(uTime * 0.6 + vAt.x * 0.11 + vAt.z * 0.09) * sin(uTime * 0.37 + vAt.y * 0.13);
          gl_FragColor = vec4(vTint * (face * face * vAlong * vAlong * drift * 0.3), 0.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    this.root.add(mesh);
  }

  /**
   * Cytoplasm is packed: free ribosomes, little transport bubbles, folded proteins and bright specks,
   * thickest round the rail. They are also what makes the submarine feel like it is moving.
   */
  private crowd(): void {
    const r = rng(5), p = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), colour = new THREE.Color();
    const lit = withLook(new THREE.MeshLambertMaterial({vertexColors: true}), {lit: true, drift: 0.9});
    const bright = withLook(new THREE.MeshBasicMaterial({fog: true}), {bloom: 1, drift: 1.4});
    bright.toneMapped = false;
    const rail: THREE.Vector3[] = [];
    for (let i = 0; i <= 400; i++) rail.push(this.curve.getPointAt(i / 400));
    const scatter = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, colours: number[], small: number, big: number, far: number, clear: number): void => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      for (let placed = 0; placed < count;) {
        this.curve.getPointAt(r(), p);
        d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
        if (d.lengthSq() > 1 || d.lengthSq() < 0.001) continue;
        p.addScaledVector(d.normalize(), clear + far * r() * r());
        const from = p.length();
        if (from < 34 || Math.abs(from - MEMBRANE_R) < 9) continue;
        // nothing right in front of the lens
        if (rail.some(at => at.distanceToSquared(p) < clear * clear * 0.8)) continue;
        const size = small + (big - small) * r() * r();
        q.setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3));
        m.compose(p, q, new THREE.Vector3(size, size, size));
        mesh.setMatrixAt(placed, m); mesh.setColorAt(placed, colour.setHex(colours[Math.floor(r() * colours.length)]));
        placed++;
      }
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.crowds.push({mesh, full: count});
      this.triangles += count * (geometry.index ? geometry.index.count / 3 : 12);
    };
    scatter(blocks(RIBOSOME), lit, 950, [0xc9925c, 0xd9a86c, 0xb98050], 0.7, 1.3, 50, 8);
    scatter(blocks(BUBBLE), lit, 300, [0xffe58a, 0xffc9de, 0xb8f4ff, 0xd8ffc8, 0xffffff], 0.6, 1.7, 56, 9);
    scatter(blocks(PROTEIN), lit, 560, [0x7fe0d0, 0xff9fc0, 0xffe08a, 0xc8b0ff, 0x9fd0ff, 0xb8f0a0], 0.6, 1.5, 54, 8);
    scatter(new THREE.BoxGeometry(1, 1, 1), bright, 260, [0xfff6c8, 0xbff4ff, 0xffd0ec], 0.1, 0.24, 46, 3.5);
  }
  /** A random spot on an organelle's surface, in the world. */
  surfacePoint(o: Organelle, out: THREE.Vector3): THREE.Vector3 {
    const pts = surfaceOf(o.model), count = pts.length / 3;
    if (!count) return out.copy(o.centre);
    const i = Math.floor(Math.random() * count) * 3;
    return out.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(o.group.matrixWorld);
  }
  /**
   * Which level of detail an organelle is drawn at. Coarse voxels take over once a fine one is under two
   * pixels across, and by then nobody can tell; the boundary is a little sticky so nothing flickers.
   */
  private pick(o: Organelle): void {
    let level = this.held ?? o.level;
    if (this.held === null) {
      const px = o.model.grid.size * o.size * this.lens / (this.coarse * Math.max(1, this.eye.distanceTo(o.centre) - o.radius));
      const fine = px * 1.12 >= 1.8 ? 0 : px * 1.12 >= 0.9 ? 1 : 2, rough = px >= 1.8 * 1.12 ? 0 : px >= 0.9 * 1.12 ? 1 : 2;
      if (level < fine) level = fine; else if (level > rough) level = rough;
    }
    if (level !== o.level) { o.group.remove(o.levels[o.level]); o.group.add(o.levels[level]); o.level = level; }
  }
  /** Hold every organelle at one level of detail (0 is the finest), or `null` to go back to choosing by distance. */
  detail(level: number | null): void {
    this.held = level;
    for (const o of this.organelles) this.pick(o);
  }
  /** Thin the crowd on slower machines. */
  setDetail(quality: Quality): void {
    this.coarse = quality === 'low' ? 1.8 : quality === 'medium' ? 1.35 : 1;
    const share = quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1;
    for (const c of this.crowds) c.mesh.count = Math.round(c.full * share);
    for (const o of this.organelles) if (o.far) o.group.visible = quality !== 'low';
  }

  /** Put the submarine on the rail at `u`, banking a little into turns. */
  placeSub(u: number, t: number): void {
    const p = this.a, f = this.b, f2 = this.c;
    this.frame(u + 6 / this.length, this.d, f2); this.frame(u, p, f);
    const turn = f.x * f2.z - f.z * f2.x;
    this.sub.position.copy(p).y += Math.sin(t * 0.9) * 0.14 + Math.sin(t * 0.37 + 1) * 0.1;
    this.sub.rotation.set(Math.asin(Math.max(-1, Math.min(1, f.y))), Math.atan2(-f.x, -f.z), Math.max(-0.3, Math.min(0.3, turn * 1.6)), 'YXZ');
  }
  /** Looking out from inside the bubble, the submarine itself is not drawn: it would hide whatever is below and behind, and it is never in the photos. */
  cockpit(inside: boolean): void { this.sub.visible = !inside; }

  // ---------------------------------------------------------------------------------------------
  // The toys

  /** Throw a sugar from `from` along `dir`. Hungry organelles pull it in. */
  toss(from: THREE.Vector3, dir: THREE.Vector3): void {
    const s = this.sugars.find(q => q.life <= 0) ?? this.sugars.reduce((a, q) => q.life < a.life ? q : a);
    s.mesh.position.copy(from); s.v.copy(dir).multiplyScalar(46); s.v.y += 2.4; s.life = 4.5; s.mesh.visible = true;
  }
  /** Send a sonar ping: a ring that spreads out and wakes whatever it reaches. */
  ping(from: THREE.Vector3): void {
    this.pings.push({from: from.clone(), t: 0, done: new Set()});
    const r = rng(Math.floor(this.t * 1000) + 3);
    for (let i = 0; i < 170; i++) {
      const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y);
      this.a.set(Math.cos(a) * s, y, Math.sin(a) * s);
      this.sparks.emit(this.b.copy(from).addScaledVector(this.a, 2.5), this.a.multiplyScalar(110), i % 3 ? 0x8fe8ff : 0xffffff, 1.5, 0.55);
    }
  }
  /** A puff of sparks. */
  private burst(at: THREE.Vector3, colour: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      this.a.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.sparks.emit(at, this.a, colour, 0.5 + Math.random() * 0.5, 0.3 + Math.random() * 0.25);
    }
  }
  /** An organelle meets a toy. True if it was the right one. */
  poke(o: Organelle, tool: Tool, at?: THREE.Vector3, quiet = false): boolean {
    const R = REACTIONS[o.kind], right = R.tool === tool;
    o.jolt = 1;
    if (right) {
      if (tool === 'sugar') {
        o.fed++;
        if (o.kind === 'vacuole' && o.fed <= 5) {
          // it keeps what it is given
          const snack = instance(model('sugar', M.sugar)), a = o.fed * 2.4, reach = o.model.radius * 0.38;
          snack.scale.setScalar(1.5); snack.position.copy(o.model.centre).add(new THREE.Vector3(Math.cos(a) * reach, (o.fed % 3 - 1) * reach * 0.6, Math.sin(a) * reach)); snack.rotation.set(a, a * 2, 0);
          o.group.add(snack);
        }
      }
      o.excite = o.fed >= 3 && R.big ? 11 : 7.5;
      this.burst(at ?? o.centre, R.colours[0], 30, 10);
    } else if (at) this.burst(at, 0xffffff, 9, 5);
    if (right || !quiet) this.onEvent?.({type: right ? 'react' : 'shrug', tool, organelle: o});
    return right;
  }
  /** Wake an organelle up without a toy (the calcium wave does this): it does its thing for a few seconds. */
  stir(o: Organelle, seconds: number): void { o.excite = Math.max(o.excite, Math.min(7.5, seconds)); o.jolt = 1; }
  /** A signal from outside lands now, rather than whenever the next one was due. */
  signalNow(): void { this.life?.fireSignal(); }
  /** Is the point `p` inside this organelle's voxels (give or take a little)? */
  private touches(o: Organelle, p: THREE.Vector3): boolean {
    const g = o.model.grid, reach = o.model.radius / 0.74 * o.size + 1.5;
    if (p.distanceToSquared(o.centre) > reach * reach) return false;
    const l = o.group.worldToLocal(this.c.copy(p)), x = l.x / g.size + g.nx / 2, y = l.y / g.size + g.ny / 2, z = l.z / g.size + g.nz / 2, pad = 0.55 / g.size;
    return !!(g.get(Math.floor(x), Math.floor(y), Math.floor(z)) || g.get(Math.floor(x + pad), Math.floor(y), Math.floor(z)) || g.get(Math.floor(x - pad), Math.floor(y), Math.floor(z))
      || g.get(Math.floor(x), Math.floor(y + pad), Math.floor(z)) || g.get(Math.floor(x), Math.floor(y - pad), Math.floor(z)) || g.get(Math.floor(x), Math.floor(y), Math.floor(z + pad)) || g.get(Math.floor(x), Math.floor(y), Math.floor(z - pad)));
  }
  /** Everything settles down (before the robot's test pictures are taken). */
  calm(): void {
    for (const o of this.organelles) { o.excite = 0; o.jolt = 0; }
    for (const s of this.sugars) { s.life = 0; s.mesh.visible = false; }
    this.pings.length = 0;
    this.show?.settle();
    this.sparks.clear();
    this.update(0);
  }

  update(dt: number): void {
    const t = this.t += dt, {a, b, sparks} = this;

    // sugar in flight
    for (const s of this.sugars) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const pos = s.mesh.position, steps = Math.max(1, Math.ceil(s.v.length() * dt / 0.55));
      for (let i = 0; i < steps && s.life > 0; i++) {
        const h = dt / steps;
        let pull: Organelle | null = null, best = Infinity;
        for (const o of this.organelles) if (o.group.visible && REACTIONS[o.kind].tool === 'sugar') { const d = pos.distanceTo(o.centre) - o.radius; if (d < 9 && d < best) { best = d; pull = o; } }
        if (pull) s.v.lerp(a.copy(pull.centre).sub(pos).normalize().multiplyScalar(Math.max(26, s.v.length())), Math.min(1, h * 8)); else s.v.y -= 5 * h;
        pos.addScaledVector(s.v, h);
        const hit = pull && pos.distanceTo(pull.centre) < pull.radius * 0.5 ? pull : this.organelles.find(o => o.group.visible && this.touches(o, pos));
        if (hit) { this.poke(hit, 'sugar', pos); s.life = 0; }
        else if (Math.abs(pos.length() - MEMBRANE_R) < 6) { this.burst(pos, 0xfbe6ad, 12, 6); this.onEvent?.({type: 'splash', tool: 'sugar'}); s.life = 0; }
      }
      s.mesh.rotation.x += dt * 7; s.mesh.rotation.y += dt * 5;
      if (dt > 0) sparks.emit(pos, a.set(0, 0, 0), 0xffffff, 0.3, 0.16);
      if (s.life <= 0) s.mesh.visible = false;
    }

    // sonar rings spreading out
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const ping = this.pings[i];
      ping.t += dt;
      const reach = 2.5 + 78 * (1 - Math.exp(-1.4 * ping.t));
      for (const o of this.organelles) if (o.group.visible && !ping.done.has(o.id) && ping.from.distanceTo(o.centre) - o.radius * 0.8 < reach) { ping.done.add(o.id); this.poke(o, 'ping', undefined, true); }
      if (ping.t > 1.7) this.pings.splice(i, 1);
    }

    for (const o of this.organelles) {
      const R = REACTIONS[o.kind], big = o.fed >= 3 && !!R.big;
      // 0..1: how worked up it is right now
      let k = 0;
      if (o.excite > 0) {
        const span = big ? 11 : 7.5;
        k = Math.min(1, o.excite / 0.9, (span - o.excite) / 0.25 + 0.15);
        o.excite = Math.max(0, o.excite - dt);
      }
      o.special = o.excite > 0.25 ? (big ? R.big : R.action) : o.idle;
      o.jolt = Math.max(0, o.jolt - dt * 1.8);
      o.time += dt * (1 + (R.hurry ?? 0) * k);

      if (o.bob) o.group.position.set(o.rest.x, o.rest.y + Math.sin(t * 0.5 + o.phase) * o.bob, o.rest.z);
      if (o.spin) o.group.rotation.y += (o.spin + Math.sign(o.spin) * (R.whirl ?? 0) * k) * dt;
      if (o.rock) o.group.rotation.z = o.restRoll + Math.sin(t * 0.4 + o.phase) * o.rock;
      o.group.scale.setScalar(o.size);
      // everything that floats breathes a little
      if (o.bob) { const breath = 0.014 * Math.sin(t * 1.3 + o.phase * 2.3); o.group.scale.set(o.size * (1 + breath), o.size * (1 - breath), o.size * (1 + breath)); }
      o.animate?.(o.time, o);
      if (k > 0 || o.jolt > 0) {
        // jelly wobble: fat one way, thin the other
        const w = (0.07 + (big ? 0.05 : 0)) * k * Math.sin(t * 10 + o.phase) + 0.13 * o.jolt * o.jolt * Math.sin(t * 22), grow = 1 + (big ? 0.12 : 0.03) * k;
        o.group.scale.x *= grow * (1 + w); o.group.scale.y *= grow * (1 - w); o.group.scale.z *= grow * (1 + w);
      }
      o.group.updateWorldMatrix(true, false);
      o.centre.copy(o.model.centre).applyMatrix4(o.group.matrixWorld);
      if (o.group.visible) this.pick(o);

      if (k > 0 && dt > 0) {
        // sparks fly off its real surface
        const pts = surfaceOf(o.model), count = pts.length / 3;
        o.emit += dt * R.rate * k * (big ? 2 : 1);
        while (o.emit >= 1 && count > 0) {
          o.emit--;
          const i = Math.floor(Math.random() * count) * 3;
          a.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(o.group.matrixWorld);
          b.copy(a).sub(o.centre).normalize().multiplyScalar(R.speed * (0.5 + Math.random() * 0.7));
          sparks.emit(a, b, R.colours[Math.floor(Math.random() * R.colours.length)], R.life * (0.6 + Math.random() * 0.6), R.size * (0.7 + Math.random() * 0.6), R.lift ?? 0);
        }
      }
    }
    this.life?.update(dt);
    sparks.update(dt);
    this.propeller.rotation.z += dt * 9;
  }
}

export {modelOf};
