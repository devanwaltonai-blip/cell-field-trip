// The field trip itself: the submarine follows its rail through the cell while the student looks
// around and takes pictures. Fixed route, limited film, points for good shots.
import * as THREE from 'three';
import type {Game, Screen} from '../main.ts';
import {EYE, STOPS, REACTIONS, type Organelle, type CellEvent} from '../cell/world.ts';
import type {Cue} from '../cell/show.ts';
import {CLASSES, KINDS, isClass, type KindId} from '../cell/catalog.ts';
import {FINDER, snap, thumb, type Photo} from './photo.ts';
import {h, setText, setStyle, pipFace, chip, commas, uiScale} from './ui.ts';

export const FILM = 24;
const CRUISE = 5.2, SLOW = 1.3, FAST = 12;
const CLASS_INDEX: Partial<Record<KindId, number>> = Object.fromEntries(CLASSES.map((k, i) => [k, i]));
const CLUES: Record<string, string> = {
  nucleus: 'A giant purple ball', mito: 'An orange bean', rougher: 'Blue sheets with dots', smoother: 'Turquoise tubes',
  golgi: 'Golden pancakes', lysosome: 'A speckled green ball', centriole: 'Two pink barrels', vacuole: 'A see-through bubble',
};
/** What each reaction shows about the part's job: the first time one happens, the student is told. */
const TRICKS: Partial<Record<KindId, string>> = {
  mito: 'Mitochondria burn sugar to make energy for the cell.',
  lysosome: 'Lysosomes break things down so the pieces can be used again.',
  vacuole: 'Vacuoles store things for later. Look, it kept the sugar!',
  nucleus: 'The nucleus sends out instructions for building proteins.',
  rougher: 'Rough ER builds proteins with its ribosomes.',
  smoother: 'Smooth ER makes fats for the cell.',
  golgi: 'The Golgi packs proteins into bubbles and ships them out.',
  centriole: 'Centrioles get busy when a cell is about to divide.',
  motor: 'Motor proteins carry cargo along the cell skeleton.',
  ribosome: 'Ribosomes link amino acids into a protein.',
};
/** What Pip says, by rail point. */
const SCRIPT: [number, string][] = [
  [0, 'Shrink ray complete! We are smaller than a speck of dust. That golden wall is a cell membrane: the skin of one tiny animal cell.'],
  [1.2, 'See the purple ring? It is a channel protein, a gate through the membrane. Hang on: we are riding in with the ions!'],
  [2.7, 'We are inside! This jelly is the cytoplasm, and it never sits still. Point the square at something and click to take its picture.'],
  [3.3, 'Orange beans ahead: mitochondria, the power plants. Fill the square with ONE thing and I will learn it much better.'],
  [4.25, 'They are hungry, too. Press F to toss one some sugar! On the right, turquoise tubes: smooth ER. It makes fats.'],
  [5.5, 'Those bubbles they just flew past are vacuoles, the storage tanks. You can see what they are holding.'],
  [6.4, 'Look left! Blue sheets covered in dots: rough ER. Not everything eats sugar. Press R for a sonar ping and see who answers!'],
  [8.25, 'There it is: the nucleus, the control center. See the pink ribbons streaming out of its pores? Those are messages: copies of DNA instructions, off to the ribosomes.'],
  [10.1, 'Two pink barrels in an L shape: the centrioles. The whole cell skeleton grows out from them.'],
  [11.2, 'A stack of golden pancakes on the left? The Golgi apparatus, the post office. It packs proteins into bubbles and ships them to the membrane.'],
  [12.5, 'Speckled green balls: lysosomes, the recycling crew. They will eat anything!'],
  [13.25, 'Look right: a motor protein WALKING along its track with cargo. And on the left, a mitochondrion is about to split in two!'],
  [14.7, 'A picture of a part while it is busy is an action shot: extra points. Hold S to slow down and line one up.'],
  [17.45, 'What a view. A whole cell, every part doing its job.'],
  [19.2, 'There is the exit gate. Full speed! Next stop: my lab, where you will teach me everything we saw.'],
];
/** What the ride does when a set piece goes off: a banner, a sound, a jolt. */
const CUES: Partial<Record<Cue, {say?: string; sfx?: string; rate?: number; volume?: number; shake?: number}>> = {
  gate: {sfx: 'whoosh', shake: 0.8},
  surge: {say: 'Power surge! Mitochondria are trading sparks across our path!'},
  zap: {sfx: 'zap', shake: 0.45, volume: 0.9},
  convoy: {say: 'Heads up! A vesicle convoy, right overhead!', sfx: 'bubble', rate: 0.6},
  chase: {say: 'A lysosome is on the hunt. Watch it run that scrap down!', sfx: 'scan', rate: 0.7},
  caught: {sfx: 'gulp', volume: 1.3, shake: 0.2},
  aster: {say: 'The centrioles are lighting up the whole skeleton!', sfx: 'chime', rate: 0.8},
  volley: {say: 'Big order at the Golgi: packages away!', sfx: 'toss'},
  pop: {sfx: 'pop', volume: 0.7},
  split: {say: 'Here it goes... one mitochondrion is becoming two. Snap it!', sfx: 'success', shake: 0.3},
  current: {say: 'We caught a current. Hold on!', sfx: 'whoosh', shake: 0.9},
  wave: {say: 'A calcium wave! Every part is switching on. Action shots everywhere!', sfx: 'sonar', rate: 0.7, shake: 0.5},
  exit: {sfx: 'whoosh', shake: 0.7},
};

export class Ride implements Screen {
  u = 0; yaw = 0; pitch = 0; zoom = 1;
  film = FILM; photos: Photo[] = []; points = 0;
  private zoomGoal = 1; private speed = CRUISE; private energy = 100;
  /** How hard a current is pushing (smoothed), how much the camera is shaking, and speed streaks owed. */
  private rush = 0; private shake = 0; private streaks = 0; private popped = -9;
  /** Kinds with a clear photo (missions), and kinds photographed at all (the scanner then knows their name). */
  private found = new Set<KindId>(); private named = new Set<KindId>();
  private phase: 'launch' | 'ride' | 'ending' = 'launch';
  private clock = 0; private cooldown = 0; private paused = false; private line = 0; private typing = 0; private said = '';
  private aimed: Organelle | null = null; private aimTime = 0;
  private keys = new Set<string>(); private rmb = false;
  /** Kinds that have shown their reaction, ones just found (waiting to be announced together), and the toys' cooldowns. */
  private tricks = new Set<KindId>(); private fresh: KindId[] = []; private freshIn = 0; private shrugs = 0; private signals = 0;
  /** Good photos so far of each kind, and the little pointers that show where the missing ones are. */
  private shots = new Map<KindId, number>(); private marks: HTMLElement[] = []; private inverse = new THREE.Matrix4();
  private near: (Organelle | null)[] = CLASSES.map(() => null); private gap = new Float32Array(CLASSES.length); private markX = [0, 0, 0]; private markY = [0, 0, 0];
  private sugarWait = 0; private pingWait = 0; private chimed = -9;
  private root: HTMLElement; private off: (() => void)[] = [];
  private el: Record<string, HTMLElement> = {};
  private missionRows = new Map<KindId, HTMLElement>();
  /** Slots 0-2 are the caption, toast and discovery card; the rest are one-offs. */
  private timers: number[] = [0, 0, 0];
  private forward = new THREE.Vector3(); private to = new THREE.Vector3(); private right = new THREE.Vector3();

  constructor(private game: Game) {
    const {gfx, cell} = game;
    cell.root.visible = true; cell.sub.visible = true;
    game.cellMood();
    game.sound.music('ride');
    gfx.camera.fov = 70; gfx.camera.updateProjectionMatrix();

    const e = this.el;
    const missions = h('ul', null, ...CLASSES.map(k => { const row = h('li', null, chip(k), h('span', null, CLUES[k]), h('u', {title: 'Photos taken'}, h('i'), h('i'), h('i'))); this.missionRows.set(k, row); return row; }));
    this.root = h('div', {class: 'ride launch'},
      e.marks = h('div', {class: 'pointers'}, ...Array.from({length: 3}, () => { const mark = h('i', {hidden: true}); this.marks.push(mark); return mark; })),
      h('div', {class: 'tl'},
        h('div', {class: 'panel missions'}, h('h3', null, 'Photo missions ', e.missionCount = h('em', null, `0/${CLASSES.length}`)),
          h('p', {class: 'hint'}, 'Pip learns best from 3 good photos of each.'), missions,
          h('p', {class: 'tricks'}, 'Reactions found ', e.trickCount = h('em', null, `0/${Object.keys(TRICKS).length}`)))),
      h('div', {class: 'tr'},
        h('div', {class: 'panel stat film'}, h('small', null, 'Film'), e.film = h('b', null, String(FILM)), e.filmBar = h('div', {class: 'pips'}, ...Array.from({length: FILM}, () => h('i')))),
        h('div', {class: 'panel stat'}, h('small', null, 'Points'), e.points = h('b', null, '0'))),
      h('div', {class: 'trip'}, e.tripBar = h('i'), h('span', {class: 'from'}, 'Gate'), h('span', {class: 'to'}, 'Exit')),
      e.finder = h('div', {class: 'finder'}, h('i', {class: 'corner c1'}), h('i', {class: 'corner c2'}), h('i', {class: 'corner c3'}), h('i', {class: 'corner c4'}), h('span', {class: 'dot'}),
        e.zoomTag = h('em', {class: 'zoomtag', hidden: true}),
        e.scan = h('div', {class: 'scan'}, e.scanName = h('b'), h('div', {class: 'size'}, e.sizeMark = h('i')), e.scanHint = h('span'))),
      h('div', {class: 'panel controls'},
        h('div', {class: 'key'}, h('kbd', null, 'Click'), h('span', null, 'Take photo')),
        h('div', {class: 'key'}, h('kbd', null, 'Scroll'), e.zoom = h('span', null, 'Zoom')),
        h('div', {class: 'key meter'}, h('kbd', null, 'S'), h('span', null, 'Slow motion'), e.energy = h('i')),
        h('div', {class: 'key'}, h('kbd', null, 'F'), h('span', null, 'Toss sugar')),
        e.sonar = h('div', {class: 'key meter'}, h('kbd', null, 'R'), h('span', null, 'Sonar ping'), e.sonarBar = h('i')),
        h('div', {class: 'key'}, h('kbd', null, 'Esc'), h('span', null, 'Pause'))),
      e.caption = h('div', {class: 'panel caption', hidden: true}, h('div', {class: 'face', html: pipFace()}), h('div', null, h('small', null, 'Pip'), e.captionText = h('p'))),
      e.last = h('div', {class: 'last'}),
      e.card = h('div', {class: 'panel discover', hidden: true}),
      e.toast = h('div', {class: 'panel toast', hidden: true}),
      e.flash = h('div', {class: 'flash'}),
      e.ring = h('div', {class: 'ring'}),
      e.lock = h('div', {class: 'panel lock', hidden: true}, h('b', null, 'Click to look around'), h('span', null, 'Esc pauses the trip')),
      e.pause = h('div', {class: 'pause', hidden: true}, h('div', {class: 'panel'},
        h('h2', null, 'Trip paused'),
        h('p', {html: 'Move the mouse to look. <kbd>Click</kbd> or <kbd>Space</kbd> takes a picture.<br><kbd>Scroll</kbd> zooms. Hold <kbd>S</kbd> for slow motion, <kbd>W</kbd> to speed up.<br><kbd>F</kbd> or right-click tosses sugar. <kbd>R</kbd> sends a sonar ping. See who reacts!<br>Coloured arrows point to the parts you still need a photo of.'}),
        h('button', {class: 'btn primary', onclick: () => this.resume()}, 'Keep exploring'),
        h('button', {class: 'btn', onclick: () => this.finish()}, 'Head to the lab now'),
        h('button', {class: 'btn', onclick: () => game.toTitle()}, 'Quit to title'))),
    );
    game.hud.append(this.root);

    const on = <K extends keyof DocumentEventMap>(target: Document | HTMLElement | Window, type: K | string, fn: (e: any) => void, options?: AddEventListenerOptions) => { target.addEventListener(type, fn as EventListener, options); this.off.push(() => target.removeEventListener(type, fn as EventListener, options)); };
    on(document, 'keydown', (ev: KeyboardEvent) => {
      if (ev.repeat) return;
      this.keys.add(ev.code);
      if (ev.code === 'Space') { ev.preventDefault(); this.shoot(); }
      if (ev.code === 'KeyF') this.toss();
      if (ev.code === 'KeyR') this.ping();
      if (ev.code === 'Escape' || ev.code === 'KeyP') { if (this.paused) this.resume(); else this.pauseNow(); }
      if (ev.code === 'Enter' && this.film === 0 && this.phase === 'ride') this.finish();
    });
    on(document, 'keyup', (ev: KeyboardEvent) => this.keys.delete(ev.code));
    on(window, 'blur', () => { this.keys.clear(); this.rmb = false; });
    on(gfx.canvas, 'mousedown', (ev: MouseEvent) => {
      game.sound.unlock();
      if (this.paused || this.phase !== 'ride') return;
      if (!this.locked() && !game.driven) { void gfx.canvas.requestPointerLock(); return; }
      if (ev.button === 0) this.shoot(); else if (ev.button === 2) this.toss();
    });
    on(document, 'mouseup', (ev: MouseEvent) => { if (ev.button === 2) this.rmb = false; });
    on(gfx.canvas, 'contextmenu', (ev: Event) => ev.preventDefault());
    on(document, 'mousemove', (ev: MouseEvent) => {
      if (!this.locked() || this.paused || this.phase !== 'ride') return;
      const k = 0.0023 / this.zoom;
      this.look(this.yaw - ev.movementX * k, this.pitch - ev.movementY * k);
    });
    on(gfx.canvas, 'wheel', (ev: WheelEvent) => { ev.preventDefault(); this.setZoom(this.zoomGoal * Math.exp(-ev.deltaY * 0.0012)); }, {passive: false});
    on(document, 'pointerlockchange', () => { if (!this.locked() && this.phase === 'ride' && !this.paused && !game.driven) this.pauseNow(); this.el.lock.hidden = true; });
    cell.onEvent = ev => this.reacted(ev);
    cell.show?.reset();
    if (cell.show) cell.show.onCue = cue => this.cue(cue);
    on(window, 'resize', () => this.layout());
    this.layout();
    this.place(0);
  }

  private locked(): boolean { return document.pointerLockElement === this.game.gfx.canvas; }
  /** Size the HUD for this window: bigger type on a big screen, and the square that matches what a photo takes in. */
  private layout(): void {
    const scale = uiScale();
    this.root.style.zoom = String(scale);
    this.el.finder.style.setProperty('--side', `${FINDER * innerHeight / scale}px`);
  }
  private later(ms: number, fn: () => void): void { this.timers.push(window.setTimeout(fn, ms)); }
  look(yaw: number, pitch: number): void { this.yaw = Math.max(-2.7, Math.min(2.7, yaw)); this.pitch = Math.max(-1.3, Math.min(1.3, pitch)); }
  setZoom(z: number): void { const next = Math.max(1, Math.min(3.6, z)); if (Math.abs(next - this.zoomGoal) > 0.04) this.game.sound.sfx('zoom', {rate: 0.8 + next * 0.15, volume: 0.6}); this.zoomGoal = next; }
  private pauseNow(): void { if (this.phase !== 'ride') return; this.paused = true; this.el.pause.hidden = false; if (this.locked()) document.exitPointerLock(); }
  private resume(): void { this.paused = false; this.el.pause.hidden = true; if (!this.game.driven) void this.game.gfx.canvas.requestPointerLock(); }

  /** Turn the camera toward an organelle (scripted play-throughs, and handy for debugging). */
  aimAt(o: Organelle): void {
    const {cell} = this.game, eye = this.game.gfx.camera.position;
    this.place(0);
    this.to.copy(o.centre).sub(eye);
    const yaw = Math.atan2(-this.to.x, -this.to.z) - cell.sub.rotation.y, pitch = Math.atan2(this.to.y, Math.hypot(this.to.x, this.to.z)) - cell.sub.rotation.x;
    this.look(Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch);
    this.place(0);
  }
  /** Jump along the rail (rail point units). */
  jump(point: number): void { this.u = this.game.cell.uAt(point); this.phase = 'ride'; this.root.classList.remove('launch'); this.place(0); }

  /** Toss a sugar at whatever the square is on. */
  toss(): void {
    if (this.phase !== 'ride' || this.paused || this.sugarWait > 0) return;
    this.sugarWait = 0.28;
    const {cell, gfx, sound} = this.game, cam = gfx.camera;
    cam.getWorldDirection(this.forward);
    // thrown from just under the window, at a point well ahead on the line of sight
    this.to.copy(cam.position).addScaledVector(this.forward, 1.7); this.to.y -= 0.5;
    this.forward.multiplyScalar(45).add(cam.position).sub(this.to).normalize();
    cell.toss(this.to, this.forward);
    sound.sfx('toss', {volume: 1.3});
  }
  /** Send a sonar ping. It needs a few seconds to recharge. */
  ping(): void {
    if (this.phase !== 'ride' || this.paused) return;
    const {cell, gfx, sound} = this.game;
    if (this.pingWait > 0) { sound.sfx('empty', {volume: 0.5}); return; }
    this.pingWait = 5;
    cell.ping(gfx.camera.position);
    sound.sfx('sonar');
    const ring = this.el.ring;
    ring.classList.remove('go'); void ring.offsetWidth; ring.classList.add('go');
  }
  /** A set piece went off. */
  private cue(cue: Cue): void {
    const q = CUES[cue];
    if (!q || this.phase === 'ending') return;
    // a volley of pops is one sound every so often, not ten at once
    if (cue === 'pop') { if (this.clock - this.popped < 0.18) return; this.popped = this.clock; }
    if (q.sfx) this.game.sound.sfx(q.sfx, {rate: q.rate, volume: q.volume});
    if (q.shake) this.shake = Math.max(this.shake, q.shake);
    if (q.say) this.toast(q.say, 4600, true);
  }
  /** Something in the cell answered a toy. */
  private reacted(ev: CellEvent): void {
    const {sound} = this.game, o = ev.organelle;
    if (ev.type === 'signal') {
      if (this.phase === 'ride' && this.signals++ < 2) { sound.sfx('chime', {rate: 1.3, volume: 0.6}); this.toast('A signal from outside just reached the nucleus. Watch it answer with new messages!', 5200); }
      return;
    }
    if (ev.type === 'splash' || !o) { sound.sfx('bubble', {rate: 0.7}); return; }
    if (ev.type === 'shrug') {
      sound.sfx('pop', {rate: 0.55, volume: 0.7});
      if (this.shrugs++ % 4 === 0) this.toast('It bounced off! That one does not eat sugar. Try a sonar ping: press R.', 4200);
      return;
    }
    const big = o.fed >= 3 && !!REACTIONS[o.kind].big;
    if (ev.tool === 'sugar') { sound.sfx('gulp', {rate: 0.85 + Math.min(4, o.fed) * 0.12, volume: 1.2}); if (o.kind === 'mito') sound.sfx('zap', {rate: big ? 1.25 : 1}); }
    else if (this.clock - this.chimed > 0.5) { this.chimed = this.clock; sound.sfx('chime', {volume: 0.8}); }
    if (!this.tricks.has(o.kind) && TRICKS[o.kind]) { this.tricks.add(o.kind); this.fresh.push(o.kind); this.freshIn = 0.45; }
    else if (big && o.fed === 3) { this.toast(`${REACTIONS[o.kind].big} Quick, take its picture!`, 4200); sound.sfx('fanfare', {volume: 0.6}); }
  }
  /** Announce the reactions found in the last moment, in one go (a ping can set off several). */
  private announce(): void {
    const kinds = this.fresh.splice(0), bonus = kinds.length * 100;
    this.points += bonus;
    setText(this.el.points, commas(this.points));
    setText(this.el.trickCount, `${this.tricks.size}/${Object.keys(TRICKS).length}`);
    this.el.trickCount.parentElement!.classList.remove('pop'); void this.el.trickCount.offsetWidth; this.el.trickCount.parentElement!.classList.add('pop');
    this.game.sound.sfx('star');
    this.toast(kinds.length === 1 ? `Reaction found! +100. ${TRICKS[kinds[0]]} Snap an action shot!`
      : `${kinds.length} reactions found! +${bonus}. ${kinds.map(k => KINDS[k].name).join(', ')}: snap them while they are busy!`, 6000);
  }

  /** Move the submarine and the camera. */
  private place(dt: number): void {
    const {cell, gfx} = this.game, cam = gfx.camera, sub = cell.sub;
    cell.placeSub(this.u, this.clock);
    cell.cockpit(this.phase !== 'launch');
    sub.updateMatrixWorld(true);
    if (this.phase === 'launch') {
      // a chase view while the submarine dives for the gate
      cell.frame(this.u, this.to, this.forward);
      // the opening shot: wide, with the whole wall of the cell ahead, then swooping in behind the submarine
      const right = this.right.crossVectors(this.forward, THREE.Object3D.DEFAULT_UP).normalize(), k = Math.min(1, this.clock / 5.2), swing = (1 - k * k * (3 - 2 * k)) ** 1.5;
      cam.position.copy(sub.position).addScaledVector(this.forward, -7 - 22 * swing).addScaledVector(right, 2 + 19 * swing).y += 2.2 + 11 * swing;
      cam.lookAt(this.to.copy(sub.position).addScaledVector(this.forward, 10 - 7 * swing));
      cam.rotation.z += 0.16 * swing;
    } else {
      cam.position.copy(EYE).applyMatrix4(sub.matrixWorld);
      // a jolt or a fast current rattles the view (not the aim: the square stays where the student put it)
      const rattle = this.shake + this.rush * 0.1, c = this.clock;
      cam.position.x += Math.sin(c * 53) * rattle * 0.07; cam.position.y += Math.sin(c * 61 + 1) * rattle * 0.09;
      cam.rotation.set(Math.max(-1.45, Math.min(1.45, sub.rotation.x + this.pitch)) + Math.sin(c * 47) * rattle * 0.012, sub.rotation.y + this.yaw + Math.sin(c * 39 + 2) * rattle * 0.009,
        sub.rotation.z * 0.3 * Math.cos(this.yaw) + Math.sin(c * 31 + 4) * rattle * 0.022, 'YXZ');
    }
    this.zoom += (this.zoomGoal * (this.rmb ? 2.2 : 1) - this.zoom) * Math.min(1, dt * 9 + (dt === 0 ? 1 : 0));
    // the view opens out when the submarine is moving fast
    // the shrink ray: the trip opens on a very wide view that snaps in as the submarine shrinks into the scene
    const shrink = this.phase === 'launch' ? Math.max(0, 1 - this.clock / 1.6) ** 3 * 42 : 0;
    const fov = (70 + this.rush * 11 + shrink) / Math.max(1, Math.min(3.6 * 2.2, this.zoom));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // the lens: soft focus far off (further off when zoomed in, since that is where the student is looking), and a smear at speed
    const lens = gfx.lensFx, launch = this.phase === 'launch', z = Math.max(1, this.zoom), swept = launch ? 0 : Math.min(1, this.rush / 1.5 + Math.max(0, this.speed - 9) / 14);
    lens.rush = swept; lens.fringe = 0.0022 + swept * 0.008 + this.shake * 0.006;
    lens.soft = launch ? 0.4 : 0.8; lens.focus = (launch ? 90 : 52) * z; lens.range = 125 * z;
    cam.updateMatrixWorld();
  }

  update(dt: number): void {
    const {game} = this, {cell, sound} = game;
    if (this.paused) { cell.update(0); return; }
    this.clock += dt; this.cooldown -= dt; this.sugarWait -= dt; this.pingWait = Math.max(0, this.pingWait - dt);
    this.shake = Math.max(0, this.shake - dt * 1.3);
    const point = cell.pointAt(this.u), push = this.phase === 'launch' ? 0 : cell.show?.current(point) ?? 0;
    this.rush += (push - this.rush) * Math.min(1, dt * 2.5);
    if (this.fresh.length && (this.freshIn -= dt) <= 0) this.announce();
    const keys = this.keys;

    if (this.phase === 'launch') {
      this.speed = 7;
      if (this.clock > 5.2) { this.phase = 'ride'; this.root.classList.remove('launch'); sound.sfx('dive'); if (!this.locked() && !game.driven) this.el.lock.hidden = false; }
    } else if (this.phase === 'ride') {
      const slow = (keys.has('KeyS') || keys.has('ShiftLeft') || keys.has('ShiftRight')) && this.energy > 0, fast = keys.has('KeyW') && !slow;
      this.energy = Math.max(0, Math.min(100, this.energy + (slow ? -16 : 6) * dt));
      // a current carries the submarine along whatever the student does, though slow motion still takes the edge off it
      this.speed += ((slow ? SLOW * (1 + push * 1.4) : (fast ? FAST : CRUISE * cell.pace(this.u)) * (1 + push)) - this.speed) * Math.min(1, dt * 2.2);
      const turn = dt * 1.5 / this.zoom;
      this.look(this.yaw + ((keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)) * turn, this.pitch + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * turn);
      if (keys.has('KeyE')) this.setZoom(this.zoomGoal * (1 + dt * 1.6));
      if (keys.has('KeyQ')) this.setZoom(this.zoomGoal * (1 - dt * 1.6));
      sound.loop('brake', slow ? 0.5 : 0);
    }
    this.u = Math.min(1, this.u + this.speed * dt / cell.length);
    cell.show?.update(point, dt);
    if (this.rush > 0.12 && dt > 0) {
      // streaks: specks ahead that rush back past the window
      const cam = game.gfx.camera, side = this.to;
      cell.frame(this.u, side, this.forward);
      for (this.streaks += dt * 70 * this.rush; this.streaks >= 1; this.streaks--) {
        side.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(this.forward).setLength(3.5 + Math.random() * 11).add(cam.position).addScaledVector(this.forward, 22 + Math.random() * 30);
        cell.sparks.emit(side, this.right.copy(this.forward).multiplyScalar(-22 - 30 * this.rush), Math.random() < 0.5 ? 0xbfefff : 0xffffff, 0.75, 0.16 + Math.random() * 0.12);
      }
    }
    cell.update(dt);
    this.place(dt);
    sound.loop('engine', this.phase === 'ending' ? 0 : Math.min(1, 0.35 + this.speed / FAST * 0.45));
    sound.loop('deep', 0.6);

    if (this.phase !== 'ending' && this.u >= cell.endU) this.finish();
    this.speak(dt);
    if (this.phase === 'ride') this.scan(dt);
    this.el.scan.hidden = this.phase !== 'ride' || !this.aimed;
    this.point();

    const e = this.el;
    setStyle(e.energy, 'scale', `${(this.energy / 100).toFixed(2)} 1`);
    setStyle(e.sonarBar, 'scale', `${(1 - this.pingWait / 5).toFixed(2)} 1`);
    e.sonar.classList.toggle('wait', this.pingWait > 0);
    e.energy.parentElement!.classList.toggle('low', this.energy < 15);
    e.zoomTag.hidden = this.zoomGoal < 1.05;
    setText(e.zoomTag, `Zoom ×${this.zoomGoal.toFixed(1)}`);
    const start = cell.uAt(STOPS.gate);
    setStyle(e.tripBar, 'width', `${(Math.max(0, Math.min(1, (this.u - start) / (cell.endU - start))) * 100).toFixed(1)}%`);
  }

  /** Name whatever the middle of the viewfinder is on, and hint at how the shot would score. */
  private scan(dt: number): void {
    const {gfx, cell, sound} = this.game, cam = gfx.camera, eye = cam.position;
    cam.getWorldDirection(this.forward);
    let best: Organelle | null = null, bestAlong = Infinity;
    for (const o of cell.organelles) {
      if (!o.group.visible) continue;
      this.to.copy(o.centre).sub(eye);
      const along = this.to.dot(this.forward);
      if (along < 1 || along > 220) continue;
      const miss2 = this.to.lengthSq() - along * along, reach = o.radius * 0.8;
      if (miss2 > reach * reach) continue;
      const hit = along - Math.sqrt(reach * reach - miss2);
      if (hit < bestAlong) { bestAlong = hit; best = o; }
    }
    if (best !== this.aimed) { this.aimed = best; this.aimTime = 0; if (best) sound.sfx('scan', {volume: 0.5}); }
    this.aimTime += dt;
    this.el.finder.classList.toggle('on', !!best);
    if (!best) return;
    const kind = KINDS[best.kind], known = this.named.has(best.kind);
    setText(this.el.scanName, known ? kind.name : '? ? ?');
    setStyle(this.el.scanName, 'border-color', known ? kind.colour : 'transparent');
    if (this.aimTime === dt) for (const [k, row] of this.missionRows) row.classList.toggle('aim', k === best.kind);
    // how much of the square it would fill, roughly
    const d = this.to.copy(best.centre).sub(eye).length(), half = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * FINDER;
    const s = best.radius * 0.85 / (d * half), fill = Math.PI * s * s / 4;
    const hint = fill > 1.1 ? 'Too close: zoom out' : fill > 0.2 ? 'Great size! Click!' : fill > 0.09 ? 'Good. Bigger is better' : 'Too small: scroll to zoom in';
    setText(this.el.scanHint, known ? hint : `New! ${hint}`);
    this.el.scan.classList.toggle('good', fill > 0.2 && fill <= 1.1);
    this.el.scan.classList.toggle('bad', fill > 1.1);
    // the marker slides along the meter: small on the left, too close on the right
    setStyle(this.el.sizeMark, 'left', `${Math.round(Math.max(0, Math.min(1, Math.log(Math.max(0.02, fill) / 0.02) / Math.log(100))) * 100)}%`);
  }

  /**
   * Pointers to the mission organelles that still have no photo: a bouncing marker over one that is in
   * view, an arrow at the edge of the screen toward one that is not.
   */
  private point(): void {
    const {gfx, cell} = this.game, cam = gfx.camera, marks = this.marks, near = this.near, gap = this.gap;
    let used = 0;
    if (this.phase === 'ride' && this.film > 0 && this.found.size < CLASSES.length) {
      this.inverse.copy(cam.matrixWorld).invert();
      // the nearest one of each missing kind, then the nearest few of those
      near.fill(null);
      for (const o of cell.organelles) {
        const i = CLASS_INDEX[o.kind];
        if (i === undefined || this.found.has(o.kind) || !o.group.visible) continue;
        const d = o.centre.distanceTo(cam.position) - o.radius;
        if (d < 70 && (!near[i] || d < gap[i])) { near[i] = o; gap[i] = d; }
      }
      const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tanX = tanY * cam.aspect, scale = uiScale(), wide = innerWidth / scale, high = innerHeight / scale;
      for (let n = 0; n < marks.length; n++) {
        let next = -1;
        for (let i = 0; i < near.length; i++) if (near[i] && (next < 0 || gap[i] < gap[next])) next = i;
        if (next < 0) break;
        const o = near[next]!;
        near[next] = null;
        if (o === this.aimed) continue;
        const v = this.to.copy(o.centre).applyMatrix4(this.inverse), depth = Math.max(0.001, -v.z);
        let x = v.x / depth / tanX, y = v.y / depth / tanY, turn = 'none';
        const seen = v.z < 0 && Math.abs(x) < 0.9 && Math.abs(y) < 0.86;
        if (seen) y += o.radius / depth / tanY + 0.05;
        else {
          // on a ring just outside the viewfinder, pointing the way to turn
          const l = Math.hypot(v.x, v.y) || 1;
          x = v.x / l * 0.82 / cam.aspect; y = v.y / l * 0.82;
          turn = `${Math.round(Math.atan2(-v.y, v.x) * 180 / Math.PI)}deg`;
        }
        // two pointers on top of each other say nothing: keep the nearer
        const left = x * 0.5 + 0.5, top = 0.5 - Math.min(0.76, y) * 0.5;
        let clash = false;
        for (let q = 0; q < used; q++) if (Math.hypot(this.markX[q] - left, this.markY[q] - top) < 0.07) clash = true;
        if (clash) continue;
        const mark = marks[used], look = seen ? 'over' : 'edge';
        this.markX[used] = left; this.markY[used] = top; used++;
        if (mark.className !== look) mark.className = look;
        setStyle(mark, 'rotate', turn);
        setStyle(mark, 'translate', `${(left * wide).toFixed(1)}px ${(top * high).toFixed(1)}px`);
        setStyle(mark, '--c', KINDS[o.kind].colour);
        if (mark.hidden) mark.hidden = false;
      }
    }
    for (let i = used; i < marks.length; i++) if (!marks[i].hidden) marks[i].hidden = true;
  }

  /** Pip's running commentary. */
  private speak(dt: number): void {
    const {cell, sound} = this.game, e = this.el;
    while (this.line < SCRIPT.length && this.u >= cell.uAt(SCRIPT[this.line][0])) {
      this.said = SCRIPT[this.line++][1]; this.typing = 0;
      e.caption.hidden = false; e.captionText.textContent = '';
      window.clearTimeout(this.timers[0]);
      this.timers[0] = window.setTimeout(() => { e.caption.hidden = true; }, 2600 + this.said.length * 62);
    }
    if (this.typing < this.said.length) {
      const before = Math.floor(this.typing);
      this.typing = Math.min(this.said.length, this.typing + dt * 46);
      if (Math.floor(this.typing) !== before) {
        e.captionText.textContent = this.said.slice(0, Math.floor(this.typing));
        if (Math.floor(this.typing / 3) !== Math.floor(before / 3)) sound.sfx('blip', {rate: 0.9 + ((this.typing * 7) % 5) * 0.06, volume: 0.5, jitter: 0.2});
      }
    }
  }

  /** A message across the top. `event`: a set piece, shouted in its own colours. */
  private toast(text: string, ms = 3200, event = false): void {
    const t = this.el.toast;
    t.textContent = text; t.hidden = false;
    t.classList.toggle('event', event);
    t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
    window.clearTimeout(this.timers[1]);
    this.timers[1] = window.setTimeout(() => { t.hidden = true; }, ms);
  }

  /** Take a picture. */
  shoot(): Photo | null {
    const {game} = this, {sound} = game;
    if (this.phase !== 'ride' || this.paused || this.cooldown > 0) return null;
    if (this.film <= 0) { sound.sfx('empty'); this.toast('Out of film! Press Enter to head to the lab, or enjoy the ride.'); return null; }
    this.cooldown = 0.55;
    const photo = snap(game.gfx, game.cell, this.photos.length);
    this.film--;
    sound.sfx('shutter');

    // bonuses that depend on what has been photographed before
    const kind = photo.truth;
    let discovered: KindId | null = null;
    if (kind && photo.fill >= 0.02 && !this.named.has(kind)) {
      this.named.add(kind); discovered = kind;
      const bonus = isClass(kind) ? 300 : 250;
      photo.points.bonus += bonus; photo.points.total += bonus;
      photo.notes.unshift(`${isClass(kind) ? 'New discovery' : 'Bonus find'}! +${bonus}`);
    }
    if (kind && isClass(kind) && photo.fill >= 0.05) {
      const n = (this.shots.get(kind) ?? 0) + 1;
      this.shots.set(kind, n);
      this.missionRows.get(kind)!.querySelector(`u i:nth-child(${n})`)?.classList.add('on');
    }
    if (kind && isClass(kind) && photo.fill >= 0.05 && !this.found.has(kind)) {
      this.found.add(kind);
      const row = this.missionRows.get(kind)!;
      row.classList.add('done'); row.querySelector('span')!.textContent = KINDS[kind].name;
      setText(this.el.missionCount, `${this.found.size}/${CLASSES.length}`);
      this.later(500, () => sound.sfx(this.found.size === CLASSES.length ? 'fanfare' : 'success'));
      if (this.found.size === CLASSES.length) this.later(900, () => this.toast('All eight organelles photographed! Extra shots give Pip more to learn from.', 5000));
    }
    this.photos.push(photo);
    this.points += photo.points.total;

    const e = this.el;
    e.flash.classList.remove('go'); void e.flash.offsetWidth; e.flash.classList.add('go');
    setText(e.film, String(this.film));
    e.filmBar.children[this.film]?.classList.add('used');
    e.film.parentElement!.classList.toggle('low', this.film <= 5);
    setText(e.points, commas(this.points));
    const best = photo.points.total >= 900;
    const print = h('figure', {class: `polaroid print ${best ? 'gold' : ''}`}, thumb(photo.image, 240),
      h('figcaption', null, h('b', null, photo.verdict), h('em', null, `+${commas(photo.points.total)}`)),
      ...photo.notes.map(n => h('span', {class: 'note'}, n)), photo.tip ? h('span', {class: 'tip'}, photo.tip) : null);
    e.last.replaceChildren(print);
    if (photo.points.total >= 700) this.later(260, () => sound.sfx('star', {rate: best ? 1.2 : 1}));
    if (discovered) this.discover(discovered, photo);
    if (this.film === 0) this.later(1200, () => this.toast('That was your last shot! Press Enter to head to the lab, or enjoy the ride.', 6000));
    return photo;
  }

  private discover(kind: KindId, photo: Photo): void {
    const k = KINDS[kind], card = this.el.card;
    card.replaceChildren(
      h('small', null, isClass(kind) ? 'New discovery' : 'Bonus find'),
      h('div', {class: 'head'}, thumb(photo.image, 128), h('div', null, h('h4', {style: `--c:${k.colour}`}, k.name), h('em', null, k.job))),
      h('p', null, k.fact));
    card.hidden = false;
    card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
    this.later(350, () => this.game.sound.sfx('chime'));
    window.clearTimeout(this.timers[2]);
    this.timers[2] = window.setTimeout(() => { card.hidden = true; }, 9000);
  }

  /** The trip is over (the rail ran out, or the student chose to leave). */
  finish(): void {
    if (this.phase === 'ending') return;
    this.phase = 'ending'; this.paused = false; this.el.pause.hidden = true;
    if (this.locked()) document.exitPointerLock();
    this.root.classList.add('ending');
    this.game.sound.sfx('whoosh');
    this.later(this.game.rushed ? 0 : 1300, () => this.game.finishRide(this.photos, this.points));
  }

  dispose(): void {
    for (const off of this.off) off();
    for (const t of this.timers) window.clearTimeout(t);
    if (this.locked()) document.exitPointerLock();
    this.game.sound.stopLoops();
    this.game.cell.onEvent = null; this.game.cell.cockpit(false);
    if (this.game.cell.show) { this.game.cell.show.onCue = null; this.game.cell.show.reset(); }
    this.root.remove();
    const cam = this.game.gfx.camera;
    cam.fov = 70; cam.updateProjectionMatrix();
  }
}
