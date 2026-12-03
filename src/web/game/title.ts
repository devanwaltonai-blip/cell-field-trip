// The title screen (the submarine idling inside the cell) and Pip's briefing before the dive.
import * as THREE from 'three';
import type {Game, Screen} from '../main.ts';
import type {Quality} from '../engine/gfx.ts';
import {h, pipFace, commas} from './ui.ts';
import {FILM} from './ride.ts';

const BRIEFING = [
  'Hi! I am Pip. I am a robot, and I want to learn the parts of a cell. The trouble is, I have never seen one.',
  `So you are going inside a living cell in a tiny submarine. Take pictures of every organelle you find. You only have ${FILM} shots of film.`,
  'Back in my lab, you will feed me your pictures and I will learn from them. Then I take a test! Clear, close-up pictures make me smarter. Ready?',
];

export class Title implements Screen {
  private root: HTMLElement; private t = 0; private page = 0;
  private at = new THREE.Vector3(); private off: (() => void)[] = [];

  constructor(private game: Game) {
    const {gfx, cell, sound} = game;
    cell.root.visible = true; cell.sub.visible = true;
    game.cellMood();
    sound.music('title');
    gfx.camera.fov = 50; gfx.camera.updateProjectionMatrix();
    // the submarine sharp, the cell behind it soft, as through a microscope
    Object.assign(gfx.lensFx, {soft: 0.85, focus: 26, range: 80, fringe: 0.002});
    const best = game.best;
    const quality = h('select', {onchange: () => game.setQuality(quality.value as Quality | 'auto')},
      ...(['auto', 'high', 'medium', 'low'] as const).map(q => h('option', {value: q, selected: q === game.qualityChoice}, q === 'auto' ? 'Picture: Auto' : `Picture: ${q[0].toUpperCase()}${q.slice(1)}`)));
    const soundButton = h('button', {class: 'btn small', onclick: () => { sound.unlock(); sound.setEnabled(!sound.enabled); soundButton.textContent = sound.enabled ? 'Sound: On' : 'Sound: Off'; }}, sound.enabled ? 'Sound: On' : 'Sound: Off');
    this.root = h('div', {class: 'title'},
      h('div', {class: 'logo'},
        h('small', null, 'A field trip you need a shrink ray for'),
        h('h1', null, h('span', null, 'Cell'), ' Field Trip'),
        h('p', null, 'Ride a submarine through a living cell. Photograph its organelles. Teach a robot to know them.')),
      h('div', {class: 'menu'},
        h('button', {class: 'btn primary huge', onclick: () => this.brief()}, 'Start the trip'),
        h('div', {class: 'row'}, soundButton, quality),
        best.score ? h('p', {class: 'best'}, `Best score ${commas(best.score)} · Pip's best test ${Math.round(best.grade * 100)}%`) : null),
      h('ol', {class: 'steps'},
        h('li', null, h('b', null, '1 · Explore'), 'Look around as the submarine follows its route.'),
        h('li', null, h('b', null, '2 · Photograph'), 'Big, centered pictures score the most points.'),
        h('li', null, h('b', null, '3 · Teach'), 'Pip learns from your photos, then takes a test.')));
    game.hud.append(this.root);
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Enter' && !ev.repeat) { if (this.root.classList.contains('briefing')) this.next(); else this.brief(); } };
    document.addEventListener('keydown', key);
    this.off.push(() => document.removeEventListener('keydown', key));
  }

  private panel: HTMLElement | null = null;
  private brief(): void {
    this.game.sound.unlock(); this.game.sound.sfx('click');
    this.root.classList.add('briefing');
    this.page = 0;
    this.draw();
  }
  private next(): void {
    this.game.sound.sfx('click');
    if (++this.page >= BRIEFING.length) this.game.startRide(); else this.draw();
  }
  private draw(): void {
    const last = this.page === BRIEFING.length - 1;
    const panel = h('div', {class: 'panel brief'}, h('div', {class: 'face', html: pipFace()}),
      h('div', null, h('small', null, `Pip · ${this.page + 1} of ${BRIEFING.length}`), h('p', null, BRIEFING[this.page]),
        h('div', {class: 'row end'}, h('button', {class: 'btn primary', onclick: () => this.next()}, last ? 'Dive!' : 'Next'))));
    this.panel?.remove(); this.panel = panel; this.root.append(panel);
    this.game.sound.sfx('blip'); setTimeout(() => this.game.sound.sfx('blip', {rate: 1.2}), 90);
  }

  update(dt: number): void {
    const {cell, gfx} = this.game, cam = gfx.camera;
    this.t += dt;
    cell.update(dt);
    cell.placeSub(cell.uAt(4.45), this.t);
    const a = 0.9 + this.t * 0.07;
    this.at.copy(cell.sub.position);
    cam.position.set(this.at.x + Math.cos(a) * 12.5, this.at.y + 3.2 + Math.sin(this.t * 0.2) * 0.8, this.at.z + Math.sin(a) * 12.5);
    cam.lookAt(this.at.x, this.at.y + 1.2, this.at.z);
  }
  dispose(): void { for (const off of this.off) off(); this.root.remove(); }
}
