// Back in the lab: the student feeds each photo to Pip under a name, Pip trains on them for real
// (see ml.ts), then sits a test of pictures it has never seen. The grade is how well Pip does.
import type {Game, Screen} from '../main.ts';
import {CLASSES, KINDS, type KindId} from '../cell/catalog.ts';
import type {Photo, TestShot} from './photo.ts';
import {embed, variants, train, classify, forget, loadVision, type Sample, type Epoch} from './ml.ts';
import {h, chip, polaroid, pipFace, wait, commas, uiScale} from './ui.ts';
import type {PipMood} from '../cell/robot.ts';

const EPOCHS = 40;
interface Answer { shot: TestShot; guess: KindId | null; sure: number; scores: number[]; right: boolean; }

export class Lab implements Screen {
  private root: HTMLElement; private desk: HTMLElement; private bubble: HTMLElement; private bubbleText: HTMLElement;
  private alive = true; private off: (() => void)[] = [];
  private cursor = 0; private history: number[] = [];
  private answers: Answer[] = []; private fast = false;
  private said = ''; private typing = 0;

  constructor(private game: Game, private photos: Photo[], private points: number, private tests: TestShot[]) {
    game.cell.root.visible = false; game.labRoot.visible = true;
    game.labMood();
    game.sound.music('lab');
    forget();
    void loadVision().catch(() => {});
    this.root = h('div', {class: 'lab'},
      this.bubble = h('div', {class: 'panel bubble', hidden: true}, h('div', {class: 'face', html: pipFace()}), h('div', null, h('small', null, 'Pip'), this.bubbleText = h('p'))),
      this.desk = h('div', {class: 'panel desk'}));
    game.hud.append(this.root);
    const fit = () => { this.root.style.zoom = String(uiScale()); };
    fit(); addEventListener('resize', fit);
    this.off.push(() => removeEventListener('resize', fit));
    const key = (ev: KeyboardEvent) => this.onKey?.(ev);
    document.addEventListener('keydown', key);
    this.off.push(() => document.removeEventListener('keydown', key));
    this.album();
  }
  private onKey: ((ev: KeyboardEvent) => void) | null = null;

  private say(text: string, mood: PipMood = 'idle', seconds = 0): void {
    this.said = text; this.typing = 0; this.bubble.hidden = false; this.bubbleText.textContent = '';
    this.game.pip.feel(mood, seconds);
  }
  private show(...kids: (Node | string | null | false)[]): void { this.desk.replaceChildren(...kids.filter((k): k is Node | string => !!k)); this.desk.scrollTop = 0; }
  private button(label: string, go: () => void, kind = ''): HTMLButtonElement { return h('button', {class: `btn ${kind}`, onclick: () => { this.game.sound.sfx('click'); go(); }}, label); }

  // ------------------------------------------------------------------------------------------
  // 1. The album: every picture from the trip, with its score

  private album(): void {
    const {photos} = this;
    this.onKey = null;
    if (!photos.length) {
      this.say('You came back with no pictures! I cannot learn anything without them. Shall we go again?', 'sad');
      this.show(h('h2', null, 'An empty camera'), h('p', {class: 'lead'}, 'Pip learns from your photos, so it needs at least a few. Take the trip again and click to take pictures of the organelles you pass.'),
        h('div', {class: 'row end'}, this.button('Back to the title', () => this.game.toTitle()), this.button('Ride again', () => this.game.startRide(), 'primary')));
      return;
    }
    const best = photos.reduce((a, b) => (b.points.total > a.points.total ? b : a));
    this.say(`Welcome to my lab! You took ${photos.length} ${photos.length === 1 ? 'picture' : 'pictures'}. Now feed them to me, and tell me what each one shows.`, 'happy', 3);
    this.show(
      h('h2', null, 'Your photo album'),
      h('p', {class: 'lead'}, `${photos.length} photos · ${commas(this.points)} points. Your best shot is framed in gold.`),
      h('div', {class: 'album'}, ...photos.map(p => polaroid(p.url, h('span', null, p.verdict, h('em', null, `+${commas(p.points.total)}`)), p === best ? 'gold' : ''))),
      h('div', {class: 'row end'}, this.button('Feed Pip', () => this.sort(), 'primary')));
  }

  // ------------------------------------------------------------------------------------------
  // 2. Sorting: the student is the teacher, so the student names each picture

  private sort(): void {
    const {photos, game} = this;
    for (const p of photos) p.label = undefined;
    this.cursor = 0; this.history = [];
    this.say('For each picture, click the part of the cell it shows. If you tell me the wrong name, I will learn the wrong thing!');
    const file = (label: KindId | null) => {
      const photo = photos[this.cursor];
      if (!photo) return;
      photo.label = label;
      this.history.push(this.cursor);
      this.cursor++;
      if (label) { game.sound.sfx('gulp', {rate: 0.85 + CLASSES.indexOf(label) * 0.05}); game.pip.feel('eat', 0.7); } else game.sound.sfx('toss');
      draw(label);
    };
    const undo = () => {
      const last = this.history.pop();
      if (last === undefined) return;
      photos[last].label = undefined; this.cursor = last;
      game.sound.sfx('page');
      draw();
    };
    this.onKey = ev => {
      const n = Number(ev.key);
      if (n >= 1 && n <= CLASSES.length) file(CLASSES[n - 1]);
      else if (ev.key === '0' || ev.key.toLowerCase() === 'x') file(null);
      else if (ev.key === 'Backspace') undo();
      else if (ev.key === 'Enter' && this.cursor >= photos.length && photos.some(p => p.label)) this.train();
    };
    const draw = (fedTo?: KindId | null) => {
      const photo = photos[this.cursor], counts = new Map<KindId, number>();
      for (const p of photos) if (p.label) counts.set(p.label, (counts.get(p.label) ?? 0) + 1);
      const bins = h('div', {class: 'bins'}, ...CLASSES.map((k, i) => h('button', {class: `bin ${fedTo === k ? 'fed' : ''}`, disabled: !photo, onclick: () => file(k)},
        chip(k), h('b', null, KINDS[k].name), h('span', null, KINDS[k].job), h('kbd', null, String(i + 1)), counts.get(k) ? h('em', null, `×${counts.get(k)}`) : null)),
        h('button', {class: 'bin toss', disabled: !photo, onclick: () => file(null)}, h('b', null, 'Toss it'), h('span', null, 'Too blurry, or not sure'), h('kbd', null, 'X')));
      const tray = h('div', {class: 'tray'}, ...photos.map((p, i) => h('img', {src: p.url, alt: '', class: i < this.cursor ? (p.label ? 'fed' : 'tossed') : i === this.cursor ? 'now' : ''})));
      if (photo) {
        this.show(
          h('div', {class: 'row'}, h('h2', null, 'What is in this picture?'), h('span', {class: 'count'}, `Photo ${this.cursor + 1} of ${photos.length}`)),
          h('div', {class: 'sort'}, polaroid(photo.url, null, 'big pop'), bins), tray,
          h('div', {class: 'row end'}, this.button('Field guide', () => this.guide()), this.history.length ? this.button('Undo', undo) : null));
        return;
      }
      const missing = CLASSES.filter(k => !counts.get(k)), fed = photos.filter(p => p.label).length;
      if (!fed) this.say('You tossed every picture! I need at least one to learn from. Press Undo and feed me a few.', 'sad');
      else if (missing.length) this.say(`I have no pictures of ${missing.length === 1 ? 'one part' : `${missing.length} parts`}, so I will have to guess those. Ready when you are!`, 'think', 4);
      else this.say('A picture of everything! I am ready to study.', 'happy', 3);
      this.show(
        h('div', {class: 'row'}, h('h2', null, 'Pip is full!'), h('span', {class: 'count'}, `${fed} of ${photos.length} photos fed`)),
        h('div', {class: 'fed-list'}, ...CLASSES.map(k => h('div', {class: counts.get(k) ? '' : 'none'}, chip(k), h('b', null, KINDS[k].name), h('em', null, counts.get(k) ? `${counts.get(k)} ${counts.get(k) === 1 ? 'photo' : 'photos'}` : 'no photos')))),
        tray,
        h('div', {class: 'row end'}, this.button('Undo', undo), fed ? this.button('Train Pip!', () => this.train(), 'primary') : this.button('Ride again', () => game.startRide(), 'primary')));
    };
    draw();
  }

  /** The field guide: every organelle in words, so naming a picture means matching what you see. */
  private guide(): void {
    const sheet = h('div', {class: 'guide'}, h('div', {class: 'panel'},
      h('div', {class: 'row'}, h('h2', null, 'Field guide'), this.button('Close', () => sheet.remove(), 'primary')),
      h('div', {class: 'cards'}, ...CLASSES.map(k => h('div', {class: 'card'}, h('h4', null, chip(k), KINDS[k].name), h('em', null, KINDS[k].job), h('p', {class: 'look'}, `Looks like: ${KINDS[k].look}`), h('p', null, KINDS[k].fact))))));
    this.root.append(sheet);
  }

  // ------------------------------------------------------------------------------------------
  // 3. Training, for real

  private async train(): Promise<void> {
    const {game, photos} = this;
    this.onKey = null;
    const fed = photos.filter(p => p.label);
    this.say('Studying! First I look closely at every picture you gave me…', 'think');
    const bar = h('i'), status = h('p', {class: 'lead'}, 'Pip is looking at your pictures'), canvas = h('canvas', {width: 640, height: 220});
    const film = h('div', {class: 'tray studying'}, ...fed.map(p => h('img', {src: p.url, alt: ''})));
    const round = h('b', null, '–'), marks = h('b', null, '–');
    this.show(
      h('h2', null, 'Pip is learning'),
      status, h('div', {class: 'progress'}, bar), film,
      h('div', {class: 'chart'}, canvas, h('div', {class: 'legend'}, h('span', null, 'Practice round ', round), h('span', null, 'Pictures it gets right: ', marks))),
      h('p', {class: 'small'}, 'How it works: Pip guesses what each picture shows, checks your label, and nudges its brain a little. Then it tries again, 40 times over. That is how a neural network learns: from examples, not rules.'));
    const history: Epoch[] = [];
    const chart = () => drawChart(canvas, history, EPOCHS);
    chart();
    try {
      // every photo is studied four ways: as it is, mirrored, cropped, and a little brighter or darker
      const images: HTMLCanvasElement[] = [], labels: number[] = [];
      fed.forEach(p => { for (const v of variants(p.image, p.index)) { images.push(v); labels.push(CLASSES.indexOf(p.label!)); } });
      const features = await embed(images, done => {
        bar.style.width = `${done * 45}%`;
        const seen = Math.floor(done * fed.length);
        film.querySelectorAll('img').forEach((img, i) => img.classList.toggle('seen', i < seen));
        if (Math.random() < 0.6) game.sound.sfx('think', {volume: 0.4});
      });
      if (!this.alive) return;
      const testFeatures = await embed(this.tests.map(t => t.image), done => { bar.style.width = `${45 + done * 10}%`; });
      if (!this.alive) return;
      status.textContent = 'Pip is practicing';
      this.say('Now I practice: guess, check your label, adjust. Guess, check, adjust…', 'think');
      const samples: Sample[] = features.map((x, i) => ({x, y: labels[i]}));
      await train(samples, CLASSES.length, EPOCHS, async e => {
        history.push(e); chart();
        bar.style.width = `${55 + e.epoch / EPOCHS * 45}%`;
        round.textContent = `${e.epoch} of ${EPOCHS}`; marks.textContent = `${Math.round(e.accuracy * 100)}%`;
        if (e.epoch % 4 === 0) game.sound.sfx('tick', {rate: 0.7 + e.accuracy * 0.6});
        await wait(game.rushed ? 0 : 60);
      });
      if (!this.alive) return;
      const scores = await classify(testFeatures);
      this.answers = this.tests.map((shot, i) => {
        const s = scores[i] ?? [], top = s.length ? s.indexOf(Math.max(...s)) : -1, guess = top >= 0 ? CLASSES[top] : null;
        return {shot, guess, sure: top >= 0 ? s[top] : 0, scores: s, right: guess === shot.kind};
      });
    } catch (error) {
      console.error(error);
      if (!this.alive) return;
      this.say('Bzzt. Something went wrong in my brain. Can we try that again?', 'sad');
      this.show(h('h2', null, 'Training hit a snag'), h('p', {class: 'lead'}, String((error as Error).message ?? error)), h('div', {class: 'row end'}, this.button('Try again', () => void this.train(), 'primary')));
      return;
    }
    status.textContent = 'Training complete!';
    game.sound.sfx('success');
    this.say('I think I have got it! Give me the test: pictures I have never seen before.', 'happy', 4);
    this.desk.append(h('div', {class: 'row end'}, this.button('Start the test', () => void this.test(), 'primary')));
    this.desk.scrollTop = this.desk.scrollHeight;
    this.onKey = ev => { if (ev.key === 'Enter') void this.test(); };
  }

  // ------------------------------------------------------------------------------------------
  // 4. The test

  private async test(): Promise<void> {
    const {game, answers} = this;
    this.onKey = ev => { if (ev.key === 'Enter' || ev.key === ' ') this.fast = true; };
    this.fast = false;
    const pause = async (ms: number) => { const end = performance.now() + ms; while (this.alive && !this.fast && !game.rushed && performance.now() < end) await wait(40); };
    const dots = h('div', {class: 'dots'}, ...answers.map(() => h('i'))), stage = h('div', {class: 'exam'}), tally = h('span', {class: 'count'}, `0 of ${answers.length}`);
    this.show(h('div', {class: 'row'}, h('h2', null, 'The identification test'), tally), dots, stage,
      h('div', {class: 'row end'}, this.button('Skip to the results', () => { this.fast = true; })));
    let right = 0;
    for (let i = 0; i < answers.length && this.alive; i++) {
      const a = answers[i], k = KINDS[a.shot.kind];
      const verdict = h('div', {class: 'verdict'}), bars = h('div', {class: 'bars'});
      stage.replaceChildren(polaroid(a.shot.url, `Picture ${i + 1}${a.shot.hard ? ' · tricky' : ''}`, 'big pop'), h('div', {class: 'answer'}, h('small', null, 'Pip is thinking…'), bars, verdict));
      dots.children[i].classList.add('now');
      this.say('Hmm…', 'think');
      if (!this.fast) game.sound.sfx('think');
      await pause(950);
      if (!this.alive) return;
      // the three answers it is weighing
      const ranked = a.scores.map((s, n) => ({s, kind: CLASSES[n]})).sort((x, y) => y.s - x.s).slice(0, 3);
      bars.replaceChildren(...ranked.map((r, n) => h('div', {class: n === 0 ? 'top' : ''}, chip(r.kind), h('b', null, KINDS[r.kind].name), h('span', {class: 'bar'}, h('i', {style: `width:${Math.round(r.s * 100)}%;background:${KINDS[r.kind].colour}`})), h('em', null, `${Math.round(r.s * 100)}%`))));
      stage.querySelector('small')!.textContent = a.guess ? (a.sure > 0.75 ? 'Pip is sure:' : a.sure > 0.45 ? 'Pip thinks:' : 'Pip is guessing:') : 'Pip has no idea!';
      if (a.right) right++;
      verdict.append(a.right ? h('b', {class: 'yes'}, `✓ Correct! ${k.name}`) : h('b', {class: 'no'}, `✗ It was ${k.phrase}`));
      dots.children[i].className = a.right ? 'yes' : 'no';
      tally.textContent = `${right} of ${answers.length}`;
      if (!this.fast) game.sound.sfx(a.right ? 'right' : 'wrong');
      this.say(a.guess ? (a.sure > 0.75 ? `That is ${KINDS[a.guess].phrase}!` : `Maybe ${KINDS[a.guess].phrase}?`) : 'I never learned anything!', a.right ? 'happy' : 'sad', 1.2);
      await pause(1500);
    }
    if (this.alive) this.report();
  }

  // ------------------------------------------------------------------------------------------
  // 5. The report card

  private report(): void {
    const {game, answers, photos} = this, total = answers.length, right = answers.filter(a => a.right).length, grade = total ? right / total : 0;
    this.onKey = null;
    const stars = grade >= 0.875 ? 3 : grade >= 0.625 ? 2 : grade >= 0.375 ? 1 : 0;
    const title = ['Back to the submarine!', 'Getting there', 'Sharp eyes', 'Cell expert!'][stars];
    const score = right * 500 + this.points, record = game.saveBest(score, grade);
    game.sound.sfx(stars >= 2 ? 'fanfare' : stars ? 'success' : 'fail');
    this.say(stars === 3 ? 'I passed! You are a fantastic teacher. I can tell every part of a cell apart now!' : stars === 2 ? 'Not bad at all! With a few clearer pictures I could ace it.' : stars === 1 ? 'I got some! I need more pictures, and bigger ones, to learn the rest.' : 'Oh dear. I need many more clear pictures to learn from. Shall we dive again?', stars >= 2 ? 'cheer' : stars ? 'happy' : 'sad');

    const mislabelled = photos.filter(p => p.label && p.label !== p.truth);
    const rows = CLASSES.map(k => {
      const fed = photos.filter(p => p.label === k), good = fed.filter(p => p.truth === k), tests = answers.filter(a => a.shot.kind === k), passed = tests.filter(a => a.right).length;
      const small = good.length ? good.reduce((s, p) => s + p.fill, 0) / good.length < 0.1 : false;
      const tip = !tests.length ? 'Not on this test.'
        : !fed.length ? 'Pip never saw one. Find it next trip!'
        : !good.length ? 'The photos filed here showed something else.'
        : passed === tests.length ? (good.length >= 3 ? 'Nailed it.' : 'Got it, even from a few photos.')
        : small ? 'Your photos of it were small. Zoom in to fill the square.'
        : fed.length > good.length ? 'Some photos filed here were of other things.'
        : good.length < 3 ? 'More photos, from different sides, would help.' : 'Tricky one! Try clearer, closer shots.';
      return h('tr', null, h('td', null, chip(k), KINDS[k].name), h('td', null, String(fed.length)), h('td', {class: 'marks'}, ...tests.map(a => h('i', {class: a.right ? 'yes' : 'no'}, a.right ? '✓' : '✗'))), h('td', null, tip));
    });
    const mixups = answers.filter(a => !a.right && a.guess).slice(0, 4).map(a => h('li', null, polaroid(a.shot.url), h('span', null, 'Pip said ', h('b', null, KINDS[a.guess!].name), ', but it was ', h('b', null, KINDS[a.shot.kind].name), '.')));
    this.show(
      h('div', {class: 'grade'},
        h('div', {class: 'stars'}, ...[0, 1, 2].map(i => h('i', {class: i < stars ? 'on' : '', style: `animation-delay:${0.25 + i * 0.3}s`}, '★'))),
        h('h2', null, title),
        h('p', {class: 'big'}, 'Pip named ', h('b', null, `${right} of ${total}`), ' test pictures'),
        h('div', {class: 'totals'},
          h('div', null, h('small', null, 'Test'), h('b', null, `${Math.round(grade * 100)}%`)),
          h('div', null, h('small', null, 'Photo points'), h('b', null, commas(this.points))),
          h('div', null, h('small', null, 'Final score'), h('b', null, commas(score))),
          h('div', {class: record ? 'record' : ''}, h('small', null, record ? 'New best!' : 'Your best'), h('b', null, commas(game.best.score))))),
      h('table', {class: 'breakdown'}, h('thead', null, h('tr', null, h('th', null, 'Organelle'), h('th', null, 'Photos fed'), h('th', null, 'Test'), h('th', null, 'What happened'))), h('tbody', null, ...rows)),
      mislabelled.length ? h('div', {class: 'mixups'}, h('h3', null, `${mislabelled.length} ${mislabelled.length === 1 ? 'photo was' : 'photos were'} filed under the wrong name`),
        h('ul', null, ...mislabelled.slice(0, 6).map(p => h('li', null, polaroid(p.url), p.truth
          ? h('span', null, 'Filed as ', h('b', null, KINDS[p.label!].name), '. It really showed ', h('b', null, KINDS[p.truth].phrase), '.')
          : h('span', null, 'Filed as ', h('b', null, KINDS[p.label!].name), '. It did not show an organelle clearly.')))),
        h('p', {class: 'small'}, 'A robot only knows what its teacher shows it. Wrong labels teach wrong answers.')) : null,
      mixups.length ? h('div', {class: 'mixups'}, h('h3', null, 'Where Pip slipped'), h('ul', null, ...mixups)) : null,
      h('div', {class: 'row end'}, this.button('Back to the title', () => game.toTitle()), this.button('Dive again', () => game.startRide(), 'primary')));
    if (stars) for (let i = 0; i < stars; i++) setTimeout(() => this.alive && game.sound.sfx('star', {rate: 1 + i * 0.15}), 300 + i * 300);
  }

  update(dt: number): void {
    const {game} = this, cam = game.gfx.camera;
    game.pip.update(dt);
    // Pip stands a fifth of the way in from the left; the desk takes the rest
    const d = 6.6, width = 2 * d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect;
    cam.position.set(width * 0.3, 1.75, d);
    cam.lookAt(width * 0.3, 1.45, 0);
    if (this.typing < this.said.length) {
      const before = Math.floor(this.typing);
      this.typing = Math.min(this.said.length, this.typing + dt * 50);
      if (Math.floor(this.typing) !== before) {
        this.bubbleText.textContent = this.said.slice(0, Math.floor(this.typing));
        if (Math.floor(this.typing / 3) !== Math.floor(before / 3)) game.sound.sfx('blip', {rate: 0.9 + ((this.typing * 7) % 5) * 0.06, volume: 0.45, jitter: 0.2});
      }
    }
  }

  dispose(): void {
    this.alive = false;
    for (const off of this.off) off();
    this.root.remove();
    this.game.labRoot.visible = false;
  }
}

/** The training curve: how many of its practice pictures Pip gets right, round by round. */
function drawChart(canvas: HTMLCanvasElement, history: Epoch[], epochs: number): void {
  const ctx = canvas.getContext('2d')!, w = canvas.width, hgt = canvas.height, l = 44, r = 12, t = 12, b = 26;
  ctx.clearRect(0, 0, w, hgt);
  ctx.fillStyle = '#fffaf0'; ctx.fillRect(l, t, w - l - r, hgt - t - b);
  ctx.strokeStyle = '#2a242022'; ctx.lineWidth = 2; ctx.fillStyle = '#5b4f45'; ctx.font = '700 15px Atkinson, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const p of [0, 0.5, 1]) { const y = t + (1 - p) * (hgt - t - b); ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(w - r, y); ctx.stroke(); ctx.fillText(`${p * 100}%`, l - 6, y); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText('practice rounds', (l + w - r) / 2, hgt - b + 6);
  if (!history.length) return;
  const x = (e: number) => l + (e / epochs) * (w - l - r), y = (v: number) => t + (1 - v) * (hgt - t - b);
  ctx.strokeStyle = '#2f8f9d'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x(0), y(0));
  for (const e of history) ctx.lineTo(x(e.epoch), y(e.accuracy));
  ctx.stroke();
  const last = history[history.length - 1];
  ctx.fillStyle = '#e2672a'; ctx.fillRect(x(last.epoch) - 6, y(last.accuracy) - 6, 12, 12);
}
