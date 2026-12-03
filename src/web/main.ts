// Cell Field Trip: boot, the frame loop, and moving between the title, the ride and the lab.
import './style.css';
import * as THREE from 'three';
import {Gfx, type Quality} from './engine/gfx.ts';
import {Sound} from './engine/audio.ts';
import {Cell} from './cell/world.ts';
import {Pip} from './cell/robot.ts';
import {Title} from './game/title.ts';
import {Ride} from './game/ride.ts';
import {Lab} from './game/lab.ts';
import {makeTestShots, type Photo} from './game/photo.ts';
import {loadVision} from './game/ml.ts';
import {h} from './game/ui.ts';

export interface Screen { update(dt: number): void; dispose(): void; }

export class Game {
  gfx!: Gfx;
  sound = new Sound();
  cell = new Cell();
  pip!: Pip;
  labRoot = new THREE.Group();
  root: HTMLElement; hud: HTMLElement;
  /** A script is playing the game (no pointer lock, no waiting about). */
  driven = new URLSearchParams(location.search).has('driven');
  /** A script is filming the game: it plays at its own pace, one frame at a time (see video/capture.cjs). */
  film = new URLSearchParams(location.search).has('film');
  /** Skip the waits and fades: a script is playing, and nobody is watching. */
  get rushed(): boolean { return this.driven && !this.film; }
  /** The frame loop stands still: frames come from advance(). */
  hold = false;
  ready = false;
  screen: Screen | null = null;
  best = {score: 0, grade: 0};
  qualityChoice: Quality | 'auto' = 'auto';
  private last = 0;
  private curtain: HTMLElement; private wipe: HTMLElement;

  constructor() {
    const canvas = h('canvas', {id: 'view'});
    this.hud = h('div', {class: 'hud'});
    this.curtain = h('div', {class: 'curtain'}, h('b', null, 'Warming up the shrink ray…'), h('div', {class: 'progress'}, h('i')));
    this.wipe = h('div', {class: 'wipe'});
    this.root = h('div', {id: 'game'}, canvas, this.hud, this.wipe, this.curtain);
    document.getElementById('app')!.replaceChildren(this.root);
    try { Object.assign(this.best, JSON.parse(localStorage.getItem('cft-best') ?? '{}')); const q = localStorage.getItem('cft-quality'); if (q === 'high' || q === 'medium' || q === 'low') this.qualityChoice = q; } catch { /* first visit */ }
    try {
      this.gfx = new Gfx(canvas);
    } catch (error) {
      this.curtain.replaceChildren(h('b', null, 'This computer could not start 3D graphics.'), h('p', null, String((error as Error).message ?? error)));
      throw error;
    }
    if (this.qualityChoice !== 'auto' && this.gfx.auto) { this.gfx.auto = false; this.gfx.setQuality(this.qualityChoice); }
    addEventListener('pointerdown', () => this.sound.unlock(), {capture: true});
    addEventListener('keydown', ev => { this.sound.unlock(); if (ev.code === 'KeyM' && !ev.repeat) this.sound.setEnabled(!this.sound.enabled); }, {capture: true});
  }

  private loading(p: number, label: string): void {
    this.curtain.hidden = false;
    this.curtain.querySelector('b')!.textContent = label + '…';
    (this.curtain.querySelector('.progress i') as HTMLElement).style.width = `${Math.round(p * 100)}%`;
  }

  async boot(): Promise<void> {
    const {gfx, cell} = this;
    gfx.scene.add(cell.root, this.labRoot);
    await document.fonts?.ready;
    await cell.build((p, label) => this.loading(p * 0.92, label));
    this.pip = new Pip();
    this.labRoot.add(this.pip.root);
    this.labRoot.visible = false;
    // get every shader and buffer onto the graphics card behind the curtain
    this.cellMood();
    this.loading(0.96, 'Focusing the camera');
    await new Promise(r => setTimeout(r));
    this.warm();
    void loadVision().catch(e => console.warn(e));
    const level = new URLSearchParams(location.search).get('level');
    if (level === 'ride') this.startRide(); else this.toTitle();
    this.curtain.hidden = true;
    this.ready = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  /**
   * Pay every first-use cost now, behind the curtain, so none of them lands as a stutter in the middle of
   * the ride: shaders for things that start out hidden, all three levels of detail onto the graphics card,
   * and the buffers and shaders of the photo camera and the id camera (otherwise the first click of the shutter hangs).
   */
  private warm(): void {
    const {gfx, cell} = this, hidden: THREE.Object3D[] = [], all = new THREE.PerspectiveCamera(50, 1, 1, 1500);
    gfx.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    all.position.set(0, 0, 640); all.lookAt(0, 0, 0);
    gfx.renderer.compile(gfx.scene, gfx.camera);
    for (const level of [2, 1, 0]) { cell.detail(level); gfx.photo(all); gfx.ids(all); }
    cell.detail(null);
    gfx.render(0);
    for (const o of hidden) o.visible = false;
  }

  cellMood(): void {
    this.gfx.mood({
      high: 0x2a5f9a, low: 0x0b1236, murk: 0x4a3f98, murkAmount: 0.5, light: 0xa8d8ff, lightDir: new THREE.Vector3(0.35, 0.9, 0.3),
      key: 0xfff1d6, keyIntensity: 2.6, fill: 0xc0c8ff, fillIntensity: 1.0, skyLight: 0xeef0ff, groundLight: 0x9a94c4, hemiIntensity: 1.45,
      fog: 0x173a70, fogDensity: 0.0078, fogGlow: 0.5,
      grade: {exposure: 1.04, contrast: 0.24, saturation: 1.16, bloom: 0.7, ao: 0.95, aoRadius: 2.4, shadowTint: 0x1a1f5e, highTint: 0xfff2c4, tint: 0.08},
    });
  }
  labMood(): void {
    this.gfx.mood({
      high: 0x1f5873, low: 0x08182a, murk: 0x2a6d86, murkAmount: 0.3, light: 0x9fe8ff, lightDir: new THREE.Vector3(0.4, 0.8, 0.6),
      key: 0xfff2dc, keyIntensity: 2.7, fill: 0x5fa8ff, fillIntensity: 0.9, skyLight: 0xd4ecff, groundLight: 0x1d3a58, hemiIntensity: 1.15,
      fog: 0x0e2638, fogDensity: 0.03, fogGlow: 0.3,
      grade: {contrast: 0.2, saturation: 1.1, bloom: 0.75, ao: 0.9, aoRadius: 0.3, vignette: 0.34},
    });
    const cam = this.gfx.camera;
    cam.fov = 34; cam.updateProjectionMatrix();
  }

  /** Change screens. The new one fades up out of `tint` rather than popping in. */
  private go(make: () => Screen, tint = '#061626'): void {
    this.screen?.dispose(); this.screen = null;
    if (this.ready && !this.rushed) { const w = this.wipe; w.style.background = tint; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
    Object.assign(this.gfx.lensFx, {rush: 0, fringe: 0, soft: 0});
    this.screen = make();
  }
  toTitle(): void { this.labRoot.visible = false; this.go(() => new Title(this)); }
  startRide(): void { this.labRoot.visible = false; this.go(() => new Ride(this), '#eafcff'); }
  /** The trip is over: develop the film, set the robot's test, and open the lab. */
  finishRide(photos: Photo[], points: number): void {
    this.loading(0.4, 'Developing your film');
    const open = () => {
      this.cell.calm(); this.cell.cockpit(false);
      const tests = makeTestShots(this.gfx, this.cell);
      this.go(() => new Lab(this, photos, points, tests));
      this.curtain.hidden = true;
    };
    if (this.rushed) open(); else setTimeout(open, 450);
  }
  setQuality(q: Quality | 'auto'): void {
    this.qualityChoice = q;
    try { localStorage.setItem('cft-quality', q); } catch { /* private mode */ }
    this.gfx.auto = q === 'auto';
    this.gfx.setQuality(q === 'auto' ? 'high' : q);
  }
  /** Remember the best run. True when this one beat it. */
  saveBest(score: number, grade: number): boolean {
    const record = score > this.best.score;
    this.best = {score: Math.max(score, this.best.score), grade: Math.max(grade, this.best.grade)};
    try { localStorage.setItem('cft-best', JSON.stringify(this.best)); } catch { /* private mode */ }
    return record;
  }

  private detail = '';
  private tick(dt: number): void {
    this.cell.eye.copy(this.gfx.camera.position); this.cell.lens = this.gfx.lens;
    this.screen?.update(dt); this.sound.update();
    if (this.gfx.quality !== this.detail) this.cell.setDetail(this.detail = this.gfx.quality);
  }
  private frame = (now: number): void => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.hold) { this.tick(dt); this.gfx.render(dt); }
    requestAnimationFrame(this.frame);
  };
  /** One frame, exactly `dt` long (filming). */
  advance(dt: number): void { this.tick(dt); this.gfx.render(dt); }
  /** Run the game forward at once (scripted play-throughs). */
  step(seconds: number): void {
    for (let t = 0; t < seconds; t += 1 / 30) this.tick(1 / 30);
    this.gfx.render(1 / 30);
  }
}

const game = new Game();
(window as unknown as {__cft: Game}).__cft = game;
void game.boot().catch(error => { console.error(error); });
