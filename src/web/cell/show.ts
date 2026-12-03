// The show: set pieces that go off as the submarine reaches them, the way a theme-park ride times its
// surprises. Each is something a real cell does, turned up loud:
//   - ions pouring through the gate with the submarine          - mitochondria trading sparks of energy
//   - a convoy of vesicles crossing overhead                     - a lysosome running down a scrap and eating it
//   - a signal reaching the nucleus                              - the centrioles lighting up the whole skeleton
//   - the Golgi shipping a big order out to the membrane         - a mitochondrion finally splitting in two
//   - a current that sweeps the submarine up a bundle of fibres  - a calcium wave that wakes every part at once
// The ride tells the show where the submarine is; the show tells the ride what just happened (a cue),
// so the ride can shout about it, shake the camera and play a sound.
import * as THREE from 'three';
import {withLook, model, instance} from '../engine/gfx.ts';
import {blocks, BUBBLE} from './fx.ts';
import * as M from './models.ts';
import type {Cell, Organelle} from './world.ts';

const SKIN = 165 - 7;
export type Cue = 'gate' | 'surge' | 'zap' | 'convoy' | 'chase' | 'caught' | 'signal' | 'aster' | 'volley' | 'pop' | 'split' | 'current' | 'wave' | 'exit';
/** Where each set piece starts, in rail points. */
const TRIGGERS: [number, Cue][] = [
  [1.5, 'gate'], [2.95, 'surge'], [5.0, 'convoy'], [7.15, 'chase'], [7.95, 'signal'], [10.35, 'aster'],
  [11.55, 'volley'], [13.55, 'split'], [15.9, 'current'], [17.8, 'wave'], [19.45, 'exit'],
];
/** Stretches where a current carries the submarine: from, to (rail points), and how many times cruising speed. */
export const CURRENTS: [number, number, number][] = [[1.3, 2.75, 2.0], [15.95, 17.4, 3.1], [19.45, 21, 2.3]];

interface Flyer { a: THREE.Vector3; c: THREE.Vector3; b: THREE.Vector3; t: number; span: number; wait: number; size: number; burst: boolean; on: boolean; }
interface Label { o: Organelle; text: string; left: number; }

export class Show {
  onCue: ((cue: Cue) => void) | null = null;
  private fired = new Set<Cue>();
  private since: Partial<Record<Cue, number>> = {};
  private mesh: THREE.InstancedMesh; private flyers: Flyer[] = []; private busy = false;
  private labels: Label[] = [];
  private pulses: {tube: number; s: number}[] = []; private lengths: number[] = [];
  private mitos: Organelle[] = []; private golgi: Organelle | null = null; private centriole: Organelle | null = null;
  private steps = 0;
  /** How far the dividing mitochondrion has been pulled apart, 0..1. */
  private stretch = 0;
  private scrap: THREE.Group; private park = new THREE.Vector3(); private chaseA = new THREE.Vector3(); private chaseB = new THREE.Vector3();
  private axis = new THREE.Vector3(1, 0, 0);
  private waveFrom = new THREE.Vector3(); private waved = new Set<number>();
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private f = new THREE.Vector3(); private r = new THREE.Vector3();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private colour = new THREE.Color();
  private zAxis = new THREE.Vector3(0, 0, 1);

  constructor(private cell: Cell) {
    this.mesh = new THREE.InstancedMesh(blocks(BUBBLE), withLook(new THREE.MeshLambertMaterial({vertexColors: true}), {lit: true}), 24);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0;
    for (let i = 0; i < 24; i++) {
      this.flyers.push({a: new THREE.Vector3(), c: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, span: 1, wait: 0, size: 1, burst: false, on: false});
      this.mesh.setColorAt(i, this.colour.setHex([0xffe58a, 0xffc9a0, 0xfff0a8, 0xffd0e4][i % 4]));
    }
    cell.root.add(this.mesh);
    this.scrap = instance(model('debris', M.debris));
    this.scrap.scale.setScalar(1.7); this.scrap.visible = false;
    cell.root.add(this.scrap);

    const near = (kind: string, at: THREE.Vector3) => cell.organelles.filter(o => o.kind === kind && !o.far && !o.staged).sort((p, q) => p.rest.distanceToSquared(at) - q.rest.distanceToSquared(at));
    this.mitos = near('mito', cell.beside(3.9, 0, 0)).slice(0, 2);
    this.golgi = near('golgi', cell.beside(12, 0, 0))[0] ?? null;
    this.centriole = near('centriole', cell.beside(11, 0, 0))[0] ?? null;
    for (let i = 0; i < cell.aster; i++) { const tube = cell.tubes[i]; let l = 0; for (let k = 1; k < tube.length; k++) l += tube[k].distanceTo(tube[k - 1]); this.lengths.push(l); }

    const cast = cell.cast;
    if (cast) {
      this.park.copy(cast.chaser.rest);
      this.chaseA.copy(cell.beside(7.75, 25, -7)); this.chaseB.copy(cell.beside(7.92, -17, 5));
      this.axis.set(1, 0, 0).applyQuaternion(cast.divider.group.quaternion);
      // the dividing mitochondrion squeezes in time, and can be pulled out long just before it splits
      cast.divider.animate = (t, o) => {
        const beat = Math.sin(t * 2.4), k = this.stretch;
        o.group.scale.set((1 + 0.07 * beat) * (1 + 0.34 * k), (1 - 0.04 * beat) * (1 - 0.12 * k), (1 - 0.04 * beat) * (1 - 0.12 * k));
      };
    }
  }

  /** Back to the start of the ride: nothing has happened yet. */
  reset(): void {
    this.fired.clear(); this.since = {};
    this.settle();
    this.pulses.length = 0; this.stretch = 0; this.steps = 0; this.waved.clear();
    const cast = this.cell.cast;
    if (cast) {
      cast.chaser.rest.copy(this.park);
      cast.divider.group.visible = true; cast.divider.idle = 'Splitting in two!';
      for (const twin of cast.twins) twin.group.visible = false;
    }
  }
  /** Clear away whatever is in mid-air (the trip is over, or the robot's test pictures are about to be taken). */
  settle(): void {
    for (const flyer of this.flyers) flyer.on = false;
    this.mesh.count = 0; this.busy = false;
    this.scrap.visible = false;
    for (const l of this.labels) if (l.o.idle === l.text) l.o.idle = undefined;
    this.labels.length = 0;
    for (const cue of Object.keys(this.since) as Cue[]) delete this.since[cue];
  }

  /** How hard a current is pushing at this rail point: 0 for none, 1.5 for two and a half times cruising speed. */
  current(point: number): number {
    let push = 0;
    for (const [from, to, times] of CURRENTS) {
      const e = Math.max(0, Math.min(1, (point - from) / 0.22, (to - point) / 0.32));
      push = Math.max(push, (times - 1) * e * e * (3 - 2 * e));
    }
    return push;
  }

  /** While this lasts, a photo of `o` earns the bonus for catching it at `text`. */
  private label(o: Organelle, text: string, seconds: number): void {
    o.idle = text; o.jolt = 1;
    this.labels.push({o, text, left: seconds});
  }
  private launch(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, span: number, wait: number, size: number, burst: boolean): void {
    const flyer = this.flyers.find(f => !f.on);
    if (!flyer) return;
    flyer.a.copy(a); flyer.c.copy(c); flyer.b.copy(b); flyer.t = 0; flyer.span = span; flyer.wait = wait; flyer.size = size; flyer.burst = burst; flyer.on = true;
    this.busy = true;
  }
  private puff(at: THREE.Vector3, colours: number[], count: number, speed: number, size = 0.4): void {
    const {sparks} = this.cell;
    for (let i = 0; i < count; i++) {
      this.s.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.65));
      sparks.emit(at, this.s, colours[i % colours.length], 0.6 + Math.random() * 0.7, size * (0.7 + Math.random() * 0.6));
    }
  }
  /** A jagged bolt from one point to another. */
  private bolt(from: THREE.Vector3, to: THREE.Vector3): void {
    const {sparks} = this.cell, n = Math.max(8, Math.round(from.distanceTo(to) / 1.6));
    this.s.set(0, 0, 0);
    for (let i = 0; i <= n; i++) {
      const k = i / n, wild = Math.sin(k * Math.PI) * 3.2;
      this.c.copy(from).lerp(to, k);
      this.c.x += (Math.random() - 0.5) * wild; this.c.y += (Math.random() - 0.5) * wild; this.c.z += (Math.random() - 0.5) * wild;
      sparks.emit(this.c, this.s, i % 3 ? 0xfff6a0 : 0xffffff, 0.4 + Math.random() * 0.35, 0.5 + Math.random() * 0.3);
    }
  }

  /** `point`: where the submarine is on the rail. */
  update(point: number, dt: number): void {
    const {cell, a, b, c, f, r} = this, {sparks} = cell, cast = cell.cast;
    for (const [at, cue] of TRIGGERS) {
      if (point < at || this.fired.has(cue)) continue;
      this.fired.add(cue);
      if (point > at + 0.5) continue;   // jumped past it (a scripted run): it does not happen
      this.since[cue] = 0; this.steps = 0;
      this.begin(cue);
      this.onCue?.(cue);
    }
    if (dt <= 0) return;
    const since = this.since;
    for (const cue of Object.keys(since) as Cue[]) since[cue]! += dt;

    // ions streaming through a gate with the submarine, in or out
    for (const cue of ['gate', 'exit'] as const) {
      const t = since[cue];
      if (t === undefined) continue;
      if (t > 2.6) { delete since[cue]; continue; }
      cell.frame(cell.uAt(point), a, f, r);
      for (let n = Math.floor(dt * 90 + Math.random()); n > 0; n--) {
        b.copy(a).addScaledVector(r, (Math.random() - 0.5) * 22).addScaledVector(f, -8 + Math.random() * 40);
        b.y += (Math.random() - 0.5) * 16;
        sparks.emit(b, c.copy(f).multiplyScalar(24 + Math.random() * 22), Math.random() < 0.5 ? 0x8fe8ff : 0xfff3a0, 1.1, 0.3 + Math.random() * 0.2);
      }
    }

    // the mitochondria trade bolts across the rail
    if (since.surge !== undefined && this.mitos.length === 2) {
      const times = [0, 0.4, 0.7, 1.25, 1.5, 2.1, 2.35];
      while (this.steps < times.length && since.surge >= times[this.steps]) {
        this.steps++;
        cell.surfacePoint(this.mitos[0], a); cell.surfacePoint(this.mitos[1], b);
        this.bolt(a, b);
        this.puff(a, [0xffe36a, 0xffffff], 8, 7); this.puff(b, [0xffe36a, 0xffffff], 8, 7);
        for (const o of this.mitos) o.jolt = 1;
        this.onCue?.('zap');
      }
      if (this.steps >= times.length) delete since.surge;
    }

    // the lysosome runs down a scrap that tumbles across the rail, and eats it
    if (since.chase !== undefined && cast) {
      const t = since.chase, o = cast.chaser;
      if (t < 4.8) {
        const run = Math.min(1, t / 3.5), e = 1 - (1 - run) * (1 - run);
        this.scrap.position.copy(this.chaseA).lerp(this.chaseB, e);
        this.scrap.position.y += Math.sin(t * 3.1) * 1.2;
        this.scrap.rotation.set(t * 2.2, t * 1.7, t * 1.3);
        const k = Math.min(1, t / 4.2);
        o.rest.copy(this.park).lerp(this.chaseB, k * k * (3 - 2 * k));
        if (t > 4.2) {
          // gulp
          if (this.steps === 0) { this.steps = 1; this.label(o, 'Caught one!', 8); this.onCue?.('caught'); }
          this.scrap.scale.setScalar(1.7 * Math.max(0.01, 1 - (t - 4.2) / 0.6));
          if (Math.random() < dt * 40) this.puff(this.scrap.position, [0xc8ff6a, 0xf2ff9a], 2, 6);
        } else if (Math.random() < dt * 12) sparks.emit(this.scrap.position, this.s.set(0, 0, 0), 0xd9c8b0, 0.7, 0.26);
      } else { this.scrap.visible = false; delete since.chase; }
    }

    // pulses of light race out along the skeleton from the centrioles
    if (since.aster !== undefined) {
      const times = [0, 0.75, 1.5, 2.25];
      while (this.steps < times.length && since.aster >= times[this.steps]) {
        this.steps++;
        for (let i = 0; i < cell.aster; i++) this.pulses.push({tube: i, s: 0});
        if (this.centriole) { this.centriole.jolt = 1; this.puff(this.centriole.centre, [0xff8ac6, 0xffffff], 16, 9); }
      }
      if (this.steps >= times.length && !this.pulses.length) delete since.aster;
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const pulse = this.pulses[i], tube = cell.tubes[pulse.tube];
      pulse.s += dt * 70;
      if (pulse.s >= this.lengths[pulse.tube]) { this.pulses.splice(i, 1); continue; }
      let left = pulse.s, k = 1;
      while (k < tube.length - 1 && left > tube[k].distanceTo(tube[k - 1])) { left -= tube[k].distanceTo(tube[k - 1]); k++; }
      a.copy(tube[k - 1]).lerp(tube[k], Math.min(1, left / Math.max(0.001, tube[k].distanceTo(tube[k - 1]))));
      if (a.distanceToSquared(cell.eye) < 150 * 150) sparks.emit(a, this.s.set(0, 0, 0), pulse.tube % 2 ? 0xffd0ec : 0xffffff, 0.45, 0.62);
    }

    // the dividing mitochondrion is pulled out long, then snaps into two
    if (since.split !== undefined && cast) {
      const t = since.split, pull = 1.7;
      if (t < pull) {
        this.stretch = (t / pull) ** 2;
        cast.divider.jolt = Math.max(cast.divider.jolt, 0.3 * this.stretch);
        if (Math.random() < dt * 30) this.puff(cast.divider.centre, [0xffe36a, 0xffb347], 1, 5, 0.3);
      } else {
        if (this.steps === 0) {
          this.steps = 1;
          cast.divider.group.visible = false; cast.divider.idle = undefined;
          this.puff(cast.divider.centre, [0xffe36a, 0xffffff, 0xffb347], 46, 15, 0.5);
          for (const twin of cast.twins) { twin.group.visible = true; this.label(twin, 'Just split in two!', 10); }
        }
        // they spring apart and settle
        const k = Math.min(1, (t - pull) / 1.4), e = 1 - (1 - k) ** 3, gap = 5.5 + 5 * e + Math.sin(k * Math.PI) * 1.5;
        cast.twins[0].rest.copy(cast.divider.rest).addScaledVector(this.axis, -gap);
        cast.twins[1].rest.copy(cast.divider.rest).addScaledVector(this.axis, gap);
        if (k >= 1) { this.stretch = 0; delete since.split; }
      }
    }

    // a wave of calcium crosses the whole cell, and every part it reaches wakes up
    if (since.wave !== undefined) {
      const reach = since.wave * 85;
      for (const o of cell.organelles) {
        if (this.waved.has(o.id) || !o.group.visible || o.centre.distanceTo(this.waveFrom) - o.radius > reach) continue;
        this.waved.add(o.id);
        cell.stir(o, 9);
        if (o.centre.distanceToSquared(cell.eye) < 130 * 130) this.puff(o.centre, [0x9fffe0, 0xffffff], 10, 9);
      }
      // the front itself: a sheet of sparks where it passes near the submarine
      for (let n = Math.ceil(dt * 150); n > 0; n--) {
        a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(110).add(cell.eye).sub(this.waveFrom);
        if (a.lengthSq() < 1) continue;
        a.setLength(reach).add(this.waveFrom);
        if (a.length() < SKIN) sparks.emit(a, this.s.set(0, 0, 0), Math.random() < 0.6 ? 0x9fffe0 : 0xffffff, 0.5, 0.34);
      }
      if (reach > 2 * SKIN + 30) delete since.wave;
    }

    // whatever is flying
    if (this.busy) {
      let any = false;
      this.flyers.forEach((flyer, i) => {
        if (!flyer.on) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); return; }
        any = true;
        if (flyer.wait > 0) { flyer.wait -= dt; this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); return; }
        flyer.t += dt / flyer.span;
        const t = Math.min(1, flyer.t), u = 1 - t;
        a.set(u * u * flyer.a.x + 2 * u * t * flyer.c.x + t * t * flyer.b.x, u * u * flyer.a.y + 2 * u * t * flyer.c.y + t * t * flyer.b.y, u * u * flyer.a.z + 2 * u * t * flyer.c.z + t * t * flyer.b.z);
        if (flyer.t >= 1) {
          flyer.on = false;
          if (flyer.burst) { this.puff(a, [0xfff0a8, 0xffffff, 0xffd95a], 22, 12, 0.45); this.onCue?.('pop'); }
          this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m);
          return;
        }
        if (Math.random() < dt * 16) sparks.emit(a, this.s.set(0, 0, 0), 0xfff6c8, 0.6, 0.24);
        this.q.setFromAxisAngle(this.zAxis, flyer.t * 9 + i);
        this.m.compose(a, this.q, this.s.setScalar(flyer.size * Math.min(1, t * 10, u * 14 + 0.3)));
        this.mesh.setMatrixAt(i, this.m);
      });
      this.mesh.count = this.flyers.length;
      this.mesh.instanceMatrix.needsUpdate = true;
      if (!any) { this.busy = false; this.mesh.count = 0; }
    }

    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      if ((l.left -= dt) > 0) continue;
      if (l.o.idle === l.text) l.o.idle = undefined;
      this.labels.splice(i, 1);
    }
  }

  /** The first moment of a set piece. */
  private begin(cue: Cue): void {
    const {cell, a, b, c} = this, cast = cell.cast;
    if (cue === 'surge') for (const o of this.mitos) this.label(o, 'Power surge!', 8);
    else if (cue === 'convoy') {
      // a string of bubbles sweeping over the rail a little way ahead, right to left
      for (let i = 0; i < 12; i++) {
        const lane = (i % 3 - 1) * 2.2;
        this.launch(a.copy(cell.beside(5.75, 36, 15 + lane)), c.copy(cell.beside(5.75 + (i % 2) * 0.06, 0, 8.5 + lane * 0.5)), b.copy(cell.beside(5.8, -36, -8 + lane)), 4.6, i * 0.3, 2.1 + (i % 3) * 0.35, false);
      }
    } else if (cue === 'chase' && cast) { this.scrap.visible = true; this.scrap.scale.setScalar(1.7); this.scrap.position.copy(this.chaseA); }
    else if (cue === 'signal') cell.signalNow();
    else if (cue === 'aster' && this.centriole) this.label(this.centriole, 'Lighting up the skeleton!', 7);
    else if (cue === 'volley' && this.golgi) {
      const golgi = this.golgi, rail = cell.beside(12.25, 0, 0);
      this.label(golgi, 'Shipping a big order!', 8);
      for (let i = 0; i < 10; i++) {
        cell.surfacePoint(golgi, a);
        // over the rail and on to the skin on the far side
        b.copy(rail).multiplyScalar(2).sub(golgi.centre).add(c.set((Math.random() - 0.5) * 60, 20 + Math.random() * 50, (Math.random() - 0.5) * 60)).setLength(SKIN);
        c.copy(rail).add(this.s.set((Math.random() - 0.5) * 16, 9 + Math.random() * 12, (Math.random() - 0.5) * 16));
        this.launch(a, c, b, 2.6 + Math.random() * 0.8, 0.3 + i * 0.26, 1.7, true);
      }
    } else if (cue === 'wave') {
      // from the far side of the cell, so it sweeps toward the submarine and past it
      this.waveFrom.copy(cell.eye).multiplyScalar(-1);
      if (this.waveFrom.lengthSq() < 1) this.waveFrom.set(1, 0, 0);
      this.waveFrom.setLength(SKIN);
      this.waved.clear();
    }
  }
}
