// Taking a picture: what is in the frame, how good the shot is, and the picture itself.
// Also makes the robot's test: pictures of every organelle from places the rail never goes.
import * as THREE from 'three';
import type {Gfx} from '../engine/gfx.ts';
import {rng} from '../engine/vox.ts';
import {MEMBRANE_R, type Cell, type Organelle} from '../cell/world.ts';
import {CLASSES, KINDS, isClass, type KindId} from '../cell/catalog.ts';

/** The viewfinder is a square this fraction of the screen's height. */
export const FINDER = 0.7;
const ID_SIZE = 64;

export interface Analysis {
  subject: Organelle | null;
  /** Share of the frame the subject covers, 0..1. */
  fill: number;
  /** 1 dead centre, 0 at the edge. */
  centred: number;
  /** 1 fully inside the frame, 0 badly cut off. */
  whole: number;
  /** Subject pixels over all organelle pixels: 1 means nothing else is in the shot. */
  alone: number;
  /** Other organelles of the same kind in the shot. */
  friends: number;
}

export function analyse(ids: Uint8Array, organelles: Organelle[], size = ID_SIZE): Analysis {
  const count = new Uint32Array(256), sx = new Float64Array(256), sy = new Float64Array(256), border = new Uint32Array(256);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const id = ids[i];
    if (!id) continue;
    count[id]++; sx[id] += x; sy[id] += y;
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) border[id]++;
  }
  const total = size * size, half = (size - 1) / 2;
  let best = 0, bestWeight = 0, labelled = 0;
  for (let id = 1; id < 256; id++) {
    const c = count[id];
    labelled += c;
    if (c < total * 0.008) continue;
    const off = Math.hypot(sx[id] / c - half, sy[id] / c - half) / half;
    const weight = c * Math.max(0.15, 1.25 - off);
    if (weight > bestWeight) { bestWeight = weight; best = id; }
  }
  const subject = best ? organelles[best - 1] ?? null : null;
  if (!subject) return {subject: null, fill: 0, centred: 0, whole: 0, alone: 0, friends: 0};
  const c = count[best], off = Math.hypot(sx[best] / c - half, sy[best] / c - half) / half;
  let friends = 0;
  for (let id = 1; id < 256; id++) if (id !== best && count[id] >= total * 0.01 && organelles[id - 1]?.kind === subject.kind) friends++;
  return {
    subject, fill: c / total, centred: 1 - Math.min(1, off / 0.62),
    whole: 1 - Math.min(1, border[best] / (size * 4) / 0.14), alone: c / labelled, friends,
  };
}

export interface Points { size: number; centre: number; whole: number; bonus: number; total: number; }
export interface Photo {
  index: number;
  image: HTMLCanvasElement;
  url: string;
  /** What is really in it (null: nothing you could name). */
  truth: KindId | null;
  special?: string;
  fill: number;
  points: Points;
  /** Bonus lines, like "New discovery! +300". */
  notes: string[];
  verdict: string;
  tip: string;
  /** What the student filed it under: undefined = not sorted yet, null = tossed. */
  label?: KindId | null;
}

/** Score a shot the way a nature photographer's editor would: big, centred, all in frame. */
export function score(a: Analysis): {points: Points; verdict: string; tip: string} {
  if (!a.subject) return {points: {size: 0, centre: 0, whole: 0, bonus: 0, total: 0}, verdict: 'Nothing there', tip: 'Point the square at an organelle before you click.'};
  let size = Math.round(500 * Math.pow(Math.min(1, a.fill / 0.22), 0.8));
  if (a.fill > 0.8) size = Math.round(size * 0.75);
  const centre = Math.round(300 * a.centred), whole = Math.round(200 * a.whole), base = size + centre + whole;
  const verdict = base >= 880 ? 'Perfect shot!' : base >= 700 ? 'Great shot!' : base >= 480 ? 'Nice!' : base >= 260 ? 'Not bad' : 'Hard to see';
  const tip = a.fill < 0.1 ? 'Too small: scroll to zoom in and fill the square.' : a.whole < 0.45 && a.fill > 0.4 ? 'Too close: part of it is cut off.' : a.centred < 0.5 ? 'Off to one side: put it in the middle.' : a.whole < 0.6 ? 'Some of it is outside the square.' : '';
  return {points: {size, centre, whole, bonus: 0, total: base}, verdict, tip};
}

/** The camera that sees exactly what is inside the viewfinder square. */
export function finderView(camera: THREE.PerspectiveCamera, out: THREE.PerspectiveCamera): THREE.PerspectiveCamera {
  camera.updateMatrixWorld();
  out.position.setFromMatrixPosition(camera.matrixWorld); out.quaternion.setFromRotationMatrix(camera.matrixWorld);
  out.fov = THREE.MathUtils.radToDeg(2 * Math.atan(FINDER * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
  out.aspect = 1; out.near = camera.near; out.far = camera.far;
  out.updateProjectionMatrix();
  return out;
}

export function toCanvas(image: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  canvas.getContext('2d')!.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Give a picture its address for <img> tags, worked out the first time it is asked for. Squeezing a picture
 * into a JPEG takes a few milliseconds: too long for the moment the shutter clicks, no trouble at all in the lab.
 */
function developLater<T extends {image: HTMLCanvasElement; url: string}>(shot: T): T {
  let url = '';
  return Object.defineProperty(shot, 'url', {enumerable: true, get: () => url ||= shot.image.toDataURL('image/jpeg', 0.86)});
}
/** A small copy of a picture to put on the page straight away. */
export function thumb(image: HTMLCanvasElement, size = 160): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(image, 0, 0, size, size);
  return c;
}

const view = new THREE.PerspectiveCamera();
/** Press the shutter: look through the viewfinder, judge the shot and keep the picture. */
export function snap(gfx: Gfx, cell: Cell, index: number): Photo {
  finderView(gfx.camera, view);
  const subWas = cell.sub.visible;
  cell.sub.visible = false;
  const a = analyse(gfx.ids(view, ID_SIZE), cell.organelles);
  // the picture itself is always taken at full detail, whatever the screen is making do with
  cell.detail(0);
  const image = toCanvas(gfx.photo(view));
  cell.detail(null);
  cell.sub.visible = subWas;
  const s = score(a), notes: string[] = [];
  if (a.subject?.special && a.fill > 0.04) { s.points.bonus += 400; notes.push(`${a.subject.special} +400`); }
  if (a.friends > 0 && a.subject) { const extra = Math.min(2, a.friends) * 50; s.points.bonus += extra; notes.push(`${a.friends} more ${KINDS[a.subject.kind].plural} +${extra}`); }
  s.points.total += s.points.bonus;
  return developLater({index, image, url: '', truth: a.subject?.kind ?? null, special: a.subject?.special, fill: a.fill, points: s.points, notes, verdict: s.verdict, tip: s.tip});
}

// ---------------------------------------------------------------------------------------------
// The test

export interface TestShot { kind: KindId; image: HTMLCanvasElement; url: string; hard: boolean; }

/**
 * Two pictures of each organelle the robot has to name: an easy close-up and a harder one, smaller and
 * off to one side. They are taken from all round, so most are views the student never had from the rail.
 * Each is a fair picture: the part in plain view, with as little else in the frame as can be managed.
 */
export function makeTestShots(gfx: Gfx, cell: Cell, seed = 2026): TestShot[] {
  const r = rng(seed), cam = new THREE.PerspectiveCamera(42, 1, 0.3, 900), shots: TestShot[] = [];
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < 28; i++) { const y = 1 - (i + 0.5) / 28 * 1.7, s = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push(new THREE.Vector3(Math.cos(a) * s, y * 0.8, Math.sin(a) * s).normalize()); }
  const tan = Math.tan(THREE.MathUtils.degToRad(21)), side = new THREE.Vector3(), aim = new THREE.Vector3(), to = new THREE.Vector3(), ahead = new THREE.Vector3();
  const subWas = cell.sub.visible;
  cell.sub.visible = false;
  // hunting for a good angle only needs outlines; the pictures themselves are taken at full detail
  cell.detail(1);
  /** Other parts that sit inside the picture, in front or behind (a vacuole is see-through, so behind counts too). */
  const clutter = (o: Organelle): number => {
    cam.getWorldDirection(ahead);
    const half = THREE.MathUtils.degToRad(cam.fov) / 2;
    let n = 0;
    for (const q of cell.organelles) {
      if (q === o || !q.group.visible) continue;
      const d = to.copy(q.centre).sub(cam.position).length();
      if (to.dot(ahead) > 0 && Math.acos(Math.min(1, to.dot(ahead) / d)) - Math.atan(q.radius * 0.7 / d) < half) n++;
    }
    return n;
  };
  for (const kind of CLASSES) {
    const list = cell.organelles.filter(o => o.kind === kind), used = new Set<string>();
    for (let v = 0; v < 2; v++) {
      const hard = v === 1, want = hard ? 0.2 : 0.38, reach = Math.sqrt(4 * want / Math.PI);
      let best: {score: number; o: Organelle; d: number; position: THREE.Vector3; aim: THREE.Vector3; fov: number} | null = null;
      const start = Math.floor(r() * list.length) + v, turn = Math.floor(r() * dirs.length);
      // first ask for a clean picture; if this part never gives one, take the best there is
      search: for (const strict of [true, false]) {
        for (let n = 0; n < list.length; n++) {
          const o = list[(start + n) % list.length];
          // far enough to fit it in; a really big part gets a wider lens rather than a spot outside the cell
          const distance = Math.min(o.radius / (tan * reach), Math.max(o.radius * 1.9, 62));
          cam.fov = Math.max(30, Math.min(78, THREE.MathUtils.radToDeg(2 * Math.atan(o.radius / (distance * reach)))));
          cam.updateProjectionMatrix();
          for (let k = 0; k < dirs.length; k++) {
            const d = (turn + k * 5) % dirs.length, key = `${o.id}:${d}`;
            if (used.has(key)) continue;
            cam.position.copy(o.centre).addScaledVector(dirs[d], distance);
            if (cam.position.length() > MEMBRANE_R - 10 || (kind !== 'nucleus' && cam.position.length() < 36)) continue;
            aim.copy(o.centre);
            if (hard) aim.addScaledVector(side.crossVectors(dirs[d], THREE.Object3D.DEFAULT_UP).normalize(), o.radius * 0.45 * (k % 2 ? 1 : -1));
            cam.lookAt(aim);
            const a = analyse(gfx.ids(cam, ID_SIZE), cell.organelles);
            if (a.subject !== o || a.fill < want * (strict ? 0.5 : 0.2)) continue;
            const others = clutter(o), sc = a.alone * 2 - Math.abs(a.fill - want) / want - others * 0.35;
            if (!best || sc > best.score) best = {score: sc, o, d, position: cam.position.clone(), aim: aim.clone(), fov: cam.fov};
            if (a.alone > 0.93 && others === 0 && Math.abs(a.fill - want) < want * 0.4) break search;
          }
        }
        if (best) break;
      }
      if (!best) continue;
      used.add(`${best.o.id}:${best.d}`);
      cam.fov = best.fov; cam.updateProjectionMatrix();
      cam.position.copy(best.position); cam.lookAt(best.aim);
      cell.detail(0);
      const image = toCanvas(gfx.photo(cam));
      cell.detail(1);
      shots.push({kind, image, url: image.toDataURL('image/jpeg', 0.86), hard});
    }
  }
  cell.detail(null);
  cell.sub.visible = subWas;
  // shuffle, so the test does not go organelle by organelle
  for (let i = shots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [shots[i], shots[j]] = [shots[j], shots[i]]; }
  return shots;
}

export {isClass};
