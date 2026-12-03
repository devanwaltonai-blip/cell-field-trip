// The cell at work. None of this waits for the student: it is what a living cell is doing all the time.
//   - Messages (copies of DNA instructions) stream out of the nucleus's pores to the ribosomes.
//   - The rough ER buds off bubbles of new protein, which travel to the Golgi; the Golgi ships its
//     own bubbles to the skin, where they merge with it and empty outside.
//   - Bubbles pinch in from the skin and are carried to a lysosome to be broken down.
//   - Motor proteins haul cargo along every microtubule, out to the edge and back.
//   - Two lysosomes roam about, hunting worn-out scraps.
//   - Mitochondria leak sparks of energy and creep about; charged atoms pour in through the gates in the skin.
//   - Free ribosomes spin out chains of amino acids, which fold up into proteins and drift away.
//   - The tips of the microtubules grow slowly, then suddenly fall apart and start again.
//   - Now and then a signal from outside lands on the skin and races to the nucleus, which answers with a
//     burst of new messages.
// Everything that moves is one of three instanced meshes, so all of it costs three draw calls.
import * as THREE from 'three';
import {withLook, model, instance} from '../engine/gfx.ts';
import {blocks, BUBBLE} from './fx.ts';
import * as M from './models.ts';
import type {Cell, Organelle} from './world.ts';

const SKIN = 165 - 7;
const ROUTES = [
  {from: 'rougher', to: 'golgi', count: 28, colours: [0xffd9a0, 0xffc890], size: 1, speed: 8},
  {from: 'golgi', to: 'skin', count: 24, colours: [0xffe58a, 0xfff0a8], size: 1.3, speed: 6.5},
  {from: 'skin', to: 'lysosome', count: 14, colours: [0x8fe0d0, 0xa8f0c8], size: 1.15, speed: 5.5},
] as const;
const MESSAGES = 44, WALKERS = 48, BEADS = 9, AMINO = [0xff8a7a, 0xffd36a, 0x8fe07a, 0x7fd0ff, 0xd0a0ff];

interface Mover { route: number; a: THREE.Vector3; c: THREE.Vector3; b: THREE.Vector3; t: number; rate: number; wait: number; size: number; target: Organelle | null; }
interface Walker { tube: number; s: number; way: number; wait: number; phase: number; }
interface Hunter { o: Organelle; home: THREE.Vector3; junk: THREE.Group; state: 'hunt' | 'eat' | 'rest'; timer: number; }
interface Chain { at: Organelle; from: THREE.Vector3; dir: THREE.Vector3; side: THREE.Vector3; t: number; wait: number; }
interface Tip { k: number; state: 'grow' | 'hold' | 'fall'; timer: number; }
interface Creeper { o: Organelle; home: THREE.Vector3; axis: THREE.Vector3; }

export class Life {
  private bubbles: THREE.InstancedMesh; private ribbons: THREE.InstancedMesh;
  private movers: Mover[] = []; private messages: Mover[] = []; private walkers: Walker[] = []; private hunters: Hunter[] = [];
  private lengths: number[][] = [];
  private by: Record<string, Organelle[]> = {};
  private ions = 0; private t = 0;
  private beads: THREE.InstancedMesh | null = null; private chains: Chain[] = [];
  private tips: Tip[] = []; private creepers: Creeper[] = [];
  /** The signal: where it landed, where on the nucleus it is going, how far along it is (under 0: waiting for the next). */
  private signal = {from: new THREE.Vector3(), to: new THREE.Vector3(), t: -16, glow: 0};
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private d = new THREE.Vector3(); private s = new THREE.Vector3(); private colour = new THREE.Color();
  private zAxis = new THREE.Vector3(0, 0, 1);

  constructor(private cell: Cell) {
    for (const o of cell.organelles) (this.by[o.kind] ??= []).push(o);
    const count = ROUTES.reduce((n, r) => n + r.count, 0) + WALKERS;
    this.bubbles = new THREE.InstancedMesh(blocks(BUBBLE), withLook(new THREE.MeshLambertMaterial({vertexColors: true}), {lit: true}), count);
    const bright = withLook(new THREE.MeshBasicMaterial({fog: true}), {bloom: 1});
    bright.toneMapped = false;
    this.ribbons = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.24, 1.7), bright, MESSAGES);
    for (const mesh of [this.bubbles, this.ribbons]) { mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; cell.root.add(mesh); }

    let n = 0;
    ROUTES.forEach((r, route) => {
      for (let i = 0; i < r.count; i++, n++) {
        const mover = this.blank(route);
        this.plan(mover); mover.t = Math.random(); mover.wait = 0;
        this.movers.push(mover);
        this.bubbles.setColorAt(n, this.colour.setHex(r.colours[i % r.colours.length]));
      }
    });
    for (let i = 0; i < MESSAGES; i++) {
      const mover = this.blank(-1);
      this.send(mover); mover.t = Math.random(); mover.wait = 0;
      this.messages.push(mover);
      this.ribbons.setColorAt(i, this.colour.setHex(i % 3 ? 0xff8ad0 : 0xd9bcff));
    }
    // cargo on the skeleton: warm colours head for the edge, cool ones come home
    for (const tube of cell.tubes) { const l = [0]; for (let i = 1; i < tube.length; i++) l.push(l[i - 1] + tube[i].distanceTo(tube[i - 1])); this.lengths.push(l); }
    for (let i = 0; i < WALKERS && cell.tubes.length; i++, n++) {
      const way = i % 2 ? 1 : -1, tube = i % cell.tubes.length, w: Walker = {tube, s: Math.random() * this.lengths[tube][this.lengths[tube].length - 1], way, wait: 0, phase: Math.random() * 6};
      this.walkers.push(w);
      this.bubbles.setColorAt(n, this.colour.setHex(way > 0 ? (i % 4 ? 0xff9f6a : 0xffc04a) : (i % 4 === 1 ? 0x7fd0ff : 0xa8a0ff)));
    }

    // free ribosomes each spin out two chains
    const makers = this.by.ribosome ?? [];
    if (makers.length) {
      this.beads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), withLook(new THREE.MeshLambertMaterial({color: 0xffffff}), {lit: true}), makers.length * 2 * BEADS);
      this.beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.beads.frustumCulled = false;
      cell.root.add(this.beads);
      makers.forEach((at, i) => { for (let c = 0; c < 2; c++) {
        this.chains.push({at, from: new THREE.Vector3(), dir: new THREE.Vector3(), side: new THREE.Vector3(), t: 0, wait: (i * 2 + c) * 0.9});
        for (let b = 0; b < BEADS; b++) this.beads!.setColorAt((i * 2 + c) * BEADS + b, this.colour.setHex(AMINO[(b * 3 + i + c * 2) % AMINO.length]));
      } });
    }
    cell.tips.forEach((_, i) => this.tips.push({k: 0.3 + Math.random() * 0.7, state: i % 3 ? 'grow' : 'hold', timer: Math.random() * 14}));
    // mitochondria creep back and forth along their own length
    for (const o of this.by.mito ?? []) if (!o.animate && !o.staged) this.creepers.push({o, home: o.rest.clone(), axis: new THREE.Vector3(1, 0, 0).applyQuaternion(o.group.quaternion)});

    // two lysosomes go hunting
    const free = (this.by.lysosome ?? []).filter(o => !o.idle && !o.animate && !o.staged);
    for (const o of [free[0], free[3]].filter(Boolean)) {
      const junk = instance(model('debris', M.debris));
      cell.root.add(junk);
      const hunter: Hunter = {o, home: o.rest.clone(), junk, state: 'rest', timer: 1 + this.hunters.length * 2};
      junk.visible = false;
      this.hunters.push(hunter);
    }
  }

  private blank(route: number): Mover { return {route, a: new THREE.Vector3(), c: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, rate: 0.1, wait: 0, size: 1, target: null}; }
  private any(kind: string): Organelle | null {
    const list = this.by[kind];
    if (!list?.length) return null;
    const pick = list[Math.floor(Math.random() * list.length)];
    return pick.group.visible ? pick : list[0];
  }
  /** A spot on the inside of the skin, near `near`. */
  private skin(near: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(70).add(near);
    if (out.lengthSq() < 1) out.set(1, 0, 0);
    return out.normalize().multiplyScalar(SKIN);
  }
  /** Bend the path so it swings round the nucleus instead of through it. */
  private bend(m: Mover, speed: number): void {
    const mid = this.p.copy(m.a).add(m.b).multiplyScalar(0.5);
    if (mid.length() < 8) mid.set(Math.random() - 0.5, 1, Math.random() - 0.5);
    const clear = Math.max(mid.length(), 66);
    mid.normalize().multiplyScalar(clear);
    m.c.copy(mid).multiplyScalar(2).addScaledVector(m.a, -0.5).addScaledVector(m.b, -0.5);
    m.c.x += (Math.random() - 0.5) * 12; m.c.y += (Math.random() - 0.5) * 12; m.c.z += (Math.random() - 0.5) * 12;
    m.rate = speed / Math.max(12, m.a.distanceTo(m.c) * 0.5 + m.c.distanceTo(m.b) * 0.5 + m.a.distanceTo(m.b) * 0.5);
    m.t = 0;
  }
  private plan(m: Mover): void {
    const r = ROUTES[m.route], cell = this.cell;
    m.target = null; m.wait = 0.4 + Math.random() * 3.5; m.size = r.size * (0.8 + Math.random() * 0.45);
    if (r.from === 'skin') {
      const to = this.any(r.to);
      if (!to) return;
      m.target = to; this.skin(to.centre, m.a); m.b.copy(to.centre);
    } else {
      const from = this.any(r.from), to = r.to === 'skin' ? null : this.any(r.to);
      if (!from) return;
      cell.surfacePoint(from, m.a);
      if (to) cell.surfacePoint(to, m.b); else this.skin(m.a, m.b);
    }
    this.bend(m, r.speed);
  }
  /** A message leaves a pore of the nucleus for the rough ER, or for a string of free ribosomes. */
  private send(m: Mover): void {
    const cell = this.cell, nucleus = this.any('nucleus'), to = Math.random() < 0.75 ? this.any('rougher') : this.any('ribosome');
    m.wait = Math.random() * 2.5;
    if (!nucleus || !to) return;
    for (let tries = 0; tries < 10; tries++) { cell.surfacePoint(nucleus, m.a); if (m.a.distanceTo(nucleus.centre) > 28.5) break; }
    cell.surfacePoint(to, m.b);
    this.bend(m, 5.5);
    // short hops need no detour
    if (m.a.distanceTo(m.b) < 45) m.c.copy(m.a).add(m.b).multiplyScalar(0.5).addScaledVector(this.p.copy(m.a).normalize(), 6);
  }
  private at(m: Mover, t: number, out: THREE.Vector3): THREE.Vector3 {
    const u = 1 - t, b = m.target ? m.target.centre : m.b;
    return out.set(u * u * m.a.x + 2 * u * t * m.c.x + t * t * b.x, u * u * m.a.y + 2 * u * t * m.c.y + t * t * b.y, u * u * m.a.z + 2 * u * t * m.c.z + t * t * b.z);
  }

  update(dt: number): void {
    const {cell, m, q, p, d, s} = this, {sparks, eye} = cell, t = this.t += dt;
    let n = 0;

    // bubbles on their way
    for (const mover of this.movers) {
      const i = n++;
      if (mover.wait > 0) {
        mover.wait -= dt; m.makeScale(0, 0, 0); this.bubbles.setMatrixAt(i, m);
        if (mover.wait <= 0 && ROUTES[mover.route].from === 'skin' && mover.a.distanceToSquared(eye) < 120 * 120) {
          for (let k = 0; k < 8; k++) sparks.emit(mover.a, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(mover.a).normalize().multiplyScalar(4).addScaledVector(mover.a, -0.012), 0xa8f0c8, 0.9, 0.3);
        }
        continue;
      }
      mover.t += mover.rate * dt;
      if (mover.t >= 1) {
        this.at(mover, 1, p);
        const route = ROUTES[mover.route];
        if (p.distanceToSquared(eye) < 150 * 150) {
          if (route.to === 'skin') for (let k = 0; k < 7; k++) sparks.emit(p, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5).addScaledVector(p, 0.02), k % 2 ? 0xfff0a8 : 0xffffff, 0.9, 0.34);
          else if (mover.target) { mover.target.jolt = Math.max(mover.target.jolt, 0.55); for (let k = 0; k < 5; k++) sparks.emit(p, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4), 0xc8ff6a, 0.7, 0.3); }
        }
        this.plan(mover);
        m.makeScale(0, 0, 0); this.bubbles.setMatrixAt(i, m);
        continue;
      }
      this.at(mover, mover.t, p);
      const size = mover.size * Math.min(1, mover.t * 14, (1 - mover.t) * 14) * (1 + 0.08 * Math.sin(t * 5 + i));
      q.setFromAxisAngle(this.zAxis, t * 0.8 + i);
      m.compose(p, q, s.setScalar(size)); this.bubbles.setMatrixAt(i, m);
    }

    // cargo walking the skeleton
    for (const w of this.walkers) {
      const i = n++, tube = cell.tubes[w.tube], lengths = this.lengths[w.tube], total = lengths[lengths.length - 2];
      if (w.wait > 0) {
        w.wait -= dt; m.makeScale(0, 0, 0); this.bubbles.setMatrixAt(i, m);
        if (w.wait <= 0) { w.tube = Math.floor(Math.random() * cell.tubes.length); const l = this.lengths[w.tube]; w.s = w.way > 0 ? 0 : l[l.length - 2]; }
        continue;
      }
      w.s += w.way * 3.4 * dt;
      if (w.s < 0 || w.s > total) { w.wait = 0.5 + Math.random() * 3; m.makeScale(0, 0, 0); this.bubbles.setMatrixAt(i, m); continue; }
      let k = 1;
      while (k < lengths.length - 1 && lengths[k] < w.s) k++;
      const f = (w.s - lengths[k - 1]) / Math.max(0.001, lengths[k] - lengths[k - 1]);
      p.copy(tube[k - 1]).lerp(tube[k], f);
      // it steps, so it bobs; and it rides on top of its track
      p.y += 0.85 + Math.abs(Math.sin(t * 5.2 + w.phase)) * 0.32;
      const grow = Math.min(1, w.s / 3, (total - w.s) / 3);
      q.setFromAxisAngle(this.zAxis, Math.sin(t * 5.2 + w.phase) * 0.25);
      m.compose(p, q, s.setScalar(1.25 * Math.max(0, grow))); this.bubbles.setMatrixAt(i, m);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;

    // messages from the nucleus
    this.messages.forEach((mover, i) => {
      if (mover.wait > 0) { mover.wait -= dt; m.makeScale(0, 0, 0); this.ribbons.setMatrixAt(i, m); return; }
      mover.t += mover.rate * dt;
      if (mover.t >= 1) { this.send(mover); m.makeScale(0, 0, 0); this.ribbons.setMatrixAt(i, m); return; }
      this.at(mover, mover.t, p); this.at(mover, Math.min(1, mover.t + 0.02), d);
      d.sub(p);
      if (d.lengthSq() > 1e-8) q.setFromUnitVectors(this.zAxis, d.normalize());
      // it wriggles as it goes
      p.y += Math.sin(t * 6 + i) * 0.18;
      const grow = Math.min(1, mover.t * 10, (1 - mover.t) * 10);
      m.compose(p, q, s.set(grow, grow, grow * (0.8 + 0.3 * Math.sin(t * 7 + i * 2)))); this.ribbons.setMatrixAt(i, m);
    });
    this.ribbons.instanceMatrix.needsUpdate = true;

    // hunting lysosomes
    for (const h of this.hunters) {
      const {o, junk} = h;
      h.timer -= dt;
      junk.rotation.y += dt * 0.5; junk.rotation.x += dt * 0.3;
      if (h.state === 'rest' && h.timer <= 0) {
        // a new scrap turns up somewhere near home, off the submarine's path
        for (let tries = 0; tries < 30; tries++) {
          p.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize().multiplyScalar(9 + Math.random() * 6).add(h.home);
          if (p.length() > 60 && p.length() < SKIN - 12 && !cell.rail.some(at => at.distanceToSquared(p) < 13 * 13) && !cell.organelles.some(x => x !== o && x.centre.distanceTo(p) < x.radius + 4)) break;
        }
        junk.position.copy(p); junk.scale.setScalar(1); junk.visible = true;
        h.state = 'hunt';
      } else if (h.state === 'hunt') {
        d.copy(junk.position).sub(o.rest);
        const gap = d.length();
        if (gap < o.radius * 0.62) { h.state = 'eat'; h.timer = 1.6; o.jolt = 1; o.idle = 'Recycling an old part!'; }
        else o.rest.addScaledVector(d, Math.min(1, 2.6 * dt / gap));
      } else if (h.state === 'eat') {
        junk.scale.setScalar(Math.max(0.001, h.timer / 1.6));
        junk.position.lerp(o.centre, Math.min(1, dt * 3));
        if (Math.random() < dt * 22) sparks.emit(junk.position, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6), Math.random() < 0.5 ? 0xc8ff6a : 0xf2ff9a, 0.8, 0.36);
        if (h.timer <= 0) { junk.visible = false; h.state = 'rest'; h.timer = 5.5; }
      } else if (h.state === 'rest' && h.timer < 2.5 && o.idle) o.idle = undefined;
    }

    if (dt <= 0) return;
    this.build(dt); this.skeleton(dt); this.signalling(dt);
    for (const c of this.creepers) if (c.o.excite <= 0) c.o.rest.copy(c.home).addScaledVector(c.axis, Math.sin(t * 0.16 + c.o.phase) * 2.6);
    // mitochondria leak sparks of energy
    for (const o of this.by.mito ?? []) if (o.group.visible && o.excite <= 0 && Math.random() < dt * 2.2 && o.centre.distanceToSquared(eye) < 110 * 110) {
      cell.surfacePoint(o, p);
      sparks.emit(p, d.copy(p).sub(o.centre).normalize().multiplyScalar(2.2), 0xffe36a, 1.3, 0.24, 0.6);
    }
    // charged atoms pour in through the gates
    this.ions += dt * 16;
    while (this.ions >= 1) {
      this.ions--;
      const gate = cell.gates[Math.floor(Math.random() * cell.gates.length)];
      if (!gate || gate.distanceToSquared(eye) > 170 * 170) continue;
      d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(gate).normalize().multiplyScalar(Math.random() * 10);
      p.copy(gate).multiplyScalar(1.06).add(d);
      sparks.emit(p, d.copy(gate).normalize().multiplyScalar(-13 - Math.random() * 6), Math.random() < 0.5 ? 0x8fe8ff : 0xfff3a0, 2.6, 0.3);
    }
  }

  /** Bring the next signal forward to this moment. */
  fireSignal(): void { if (this.signal.t < 0) this.signal.t = -0.001; }

  /** Ribosomes at work: a chain of amino acids grows link by link, folds up into a protein and floats off. */
  private build(dt: number): void {
    const {cell, m, q, p, d, s} = this, beads = this.beads;
    if (!beads) return;
    const grow = BEADS * 0.55, fold = 1.1, leave = 2.2, t = this.t;
    this.chains.forEach((c, ci) => {
      const base = ci * BEADS;
      if (c.wait > 0) {
        c.wait -= dt;
        if (c.wait <= 0) {
          // it comes out of the top of a ribosome, where it can be seen from most sides
          let best = -Infinity;
          for (let tries = 0; tries < 8; tries++) { cell.surfacePoint(c.at, p); const high = p.y - c.at.centre.y + Math.random() * 2; if (high > best) { best = high; c.from.copy(p); } }
          c.dir.copy(c.from).sub(c.at.centre).setX(0).setZ(0).add(d.set(Math.random() - 0.5, 0.2, Math.random() - 0.5)).normalize();
          c.side.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(c.dir).normalize();
          c.t = 0;
        }
        m.makeScale(0, 0, 0);
        for (let b = 0; b < BEADS; b++) beads.setMatrixAt(base + b, m);
        return;
      }
      c.t += dt * (1 + (c.at.excite > 0 ? 2.5 : 0));
      const folding = Math.max(0, Math.min(1, (c.t - grow) / fold)), leaving = Math.max(0, (c.t - grow - fold) / leave);
      if (leaving >= 1) { c.wait = 0.6 + Math.random() * 2.4; return; }
      // the newest link is at the ribosome; older ones have been pushed further out
      const made = Math.min(BEADS, c.t / 0.55), ease = folding * folding * (3 - 2 * folding);
      d.copy(c.from).addScaledVector(c.dir, 2.4 + leaving * 5);
      for (let b = 0; b < BEADS; b++) {
        const age = made - b;
        if (age <= 0) { m.makeScale(0, 0, 0); beads.setMatrixAt(base + b, m); continue; }
        const out = 0.2 + (Math.min(age, BEADS) - 0.5) * 0.52;
        p.copy(c.from).addScaledVector(c.dir, out).addScaledVector(c.side, Math.sin(out * 1.5 + t * 2.4 + ci) * 0.4 * Math.min(1, out * 0.5));
        // folded: a tight knot, each link in its own place
        s.set(Math.cos(b * 2.4) * 0.45, Math.sin(b * 1.7) * 0.45, Math.sin(b * 2.4) * 0.45).add(d);
        p.lerp(s, ease);
        q.setFromAxisAngle(this.zAxis, b + t * (0.6 + leaving * 2));
        m.compose(p, q, s.setScalar(Math.min(1, age * 3) * (1 - leaving * leaving)));
        beads.setMatrixAt(base + b, m);
      }
    });
    beads.instanceMatrix.needsUpdate = true;
  }

  /** The tip of every microtubule: it grows slowly, holds, then comes apart in a hurry and starts over. */
  private skeleton(dt: number): void {
    const {cell, m, q, p, d, s} = this, bones = cell.bones;
    if (!bones) return;
    cell.tips.forEach((tip, i) => {
      const state = this.tips[i];
      if (state.state === 'grow') { state.k += dt * 0.075; if (state.k >= 1) { state.k = 1; state.state = 'hold'; state.timer = 3 + Math.random() * 16; } }
      else if (state.state === 'hold') { if ((state.timer -= dt) <= 0) state.state = 'fall'; }
      else {
        state.k -= dt * 0.55;
        d.copy(tip.b).sub(tip.a);
        p.copy(tip.a).addScaledVector(d, Math.max(0, state.k));
        // the pieces that come off drift away
        if (Math.random() < dt * 14 && p.distanceToSquared(cell.eye) < 130 * 130) cell.sparks.emit(p, s.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3.5), 0xb4bcff, 1.1, 0.3);
        if (state.k <= 0.06) { state.k = 0.06; state.state = 'grow'; }
      }
      d.copy(tip.b).sub(tip.a);
      const length = d.length();
      q.setFromUnitVectors(this.zAxis, d.normalize());
      p.copy(tip.a).addScaledVector(d, length * state.k * 0.5);
      m.compose(p, q, s.set(tip.thick, tip.thick, length * state.k));
      bones.setMatrixAt(tip.index, m);
    });
    bones.instanceMatrix.needsUpdate = true;
  }

  /**
   * A signal from outside: something lands on the skin with a flash, the news races inward as a streak
   * of light, and the nucleus answers by sending out a crowd of new messages.
   */
  private signalling(dt: number): void {
    const {cell, p, d} = this, {sparks, eye} = cell, sig = this.signal, nucleus = this.by.nucleus?.[0];
    if (!nucleus) return;
    if (sig.glow > 0) {
      // the nucleus is answering
      sig.glow -= dt;
      for (let k = 0; k < 3; k++) if (Math.random() < dt * 30) { cell.surfacePoint(nucleus, p); sparks.emit(p, d.copy(p).sub(nucleus.centre).normalize().multiplyScalar(5), Math.random() < 0.5 ? 0xff8ad0 : 0xfff0a8, 1.2, 0.42); }
      if (sig.glow <= 0 && nucleus.idle === 'Answering a signal!') nucleus.idle = undefined;
    }
    const before = sig.t;
    sig.t += dt;
    if (before < 0 && sig.t >= 0) {
      // it lands on the skin somewhere the submarine can see, on the nucleus's far side from nothing in particular
      this.skin(p.copy(eye).multiplyScalar(1.5), sig.from);
      sig.to.copy(sig.from).normalize().multiplyScalar(31.5).add(nucleus.centre);
      for (let k = 0; k < 34; k++) sparks.emit(sig.from, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(sig.from).normalize().multiplyScalar(4 + Math.random() * 9).addScaledVector(sig.from, -0.02), k % 3 ? 0xfff0a8 : 0xffffff, 1.5, 0.5);
    }
    if (sig.t < 0) return;
    const span = 2.6, k = sig.t / span;
    if (k < 1) {
      // the streak: a bright head and a tail that lingers, with a slight corkscrew
      const e = k * k * (3 - 2 * k);
      p.copy(sig.from).lerp(sig.to, e);
      d.set(-sig.from.z, 0, sig.from.x).normalize();
      p.addScaledVector(d, Math.sin(sig.t * 9) * 1.6).y += Math.cos(sig.t * 9) * 1.6;
      for (let n = 0; n < 3; n++) sparks.emit(p, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6), n ? 0xfff0a8 : 0xffffff, 0.9 + Math.random() * 0.5, n ? 0.4 : 0.75);
      return;
    }
    // it has arrived
    nucleus.jolt = 1;
    if (!nucleus.idle) nucleus.idle = 'Answering a signal!';
    sig.glow = 6.5;
    for (let n = 0; n < 40; n++) sparks.emit(sig.to, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14), n % 2 ? 0xd9bcff : 0xfff0a8, 1.1, 0.5);
    let extra = 14;
    for (const mover of this.messages) if (mover.wait > 0 && extra-- > 0) mover.wait = Math.random() * 0.8;
    cell.onEvent?.({type: 'signal'});
    sig.t = -(24 + Math.random() * 12);
  }
}
