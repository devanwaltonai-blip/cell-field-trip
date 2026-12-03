// Films a whole game for the how-to-play video: the title, one full trip through the cell, and the lab.
//
//   npm run build
//   npx electron . --drive video/capture.cjs --film --mute --out=<folder>
//
// (or "npm run film", which does both). The frames come to about 2.5 GB; without --out they go in shots/.
//
// Every frame is drawn by the real game, one thirtieth of a second of game time at a time (see
// film.page.js for the clock), and saved as a JPEG. A scripted player does the playing: it turns to
// a part of the cell, zooms until the part fills the square, and clicks, the way a careful student
// would. Nothing is staged apart from who holds the mouse.
//
// Out come three folders of frames (title, ride, lab) and marks.json, which says at which frame
// each thing happened. "node video/encode.mjs <folder>" turns the frames into the clips Remotion cuts.
//
//   CFT_TAKES=title,ride,lab   which takes to film (default: all three)
//   CFT_EVERY=10               save only every 10th frame (a quick look at the choreography)
const fs = require("node:fs");
const path = require("node:path");

const FPS = 30;
const CLASSES = ["nucleus", "mito", "rougher", "smoother", "golgi", "lysosome", "centriole", "vacuole"];
const ONLY_ONE = ["nucleus", "centriole"];
const TAKES = (process.env.CFT_TAKES || "title,ride,lab").split(",");
const EVERY = Number(process.env.CFT_EVERY) || 1;

module.exports = async ({ run, grab, out, logs }) => {
  const marks = { fps: FPS, every: EVERY, takes: {} };
  const notes = [];
  let take = null, dir = "", frames = 0, last = { pt: -1, err: 9, phase: "", film: -1 };

  await run(fs.readFileSync(path.join(__dirname, "film.page.js"), "utf8"));
  // a clean title screen: no "best score" from whoever played on this computer last
  await run("const s = document.createElement('style'); s.textContent = '.title .best{display:none}'; document.head.append(s)");

  const begin = (name) => { take = marks.takes[name] = { frames: 0, marks: [] }; frames = 0; dir = path.join(out, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); };
  const mark = (name, extra) => { take.marks.push({ name, frame: frames, ...extra }); };
  const frame = async () => {
    last = await run("return __film.step()");
    if (frames % EVERY === 0) await grab(path.join(dir, `${String(frames / EVERY).padStart(5, "0")}.jpg`), 90);
    take.frames = ++frames;
    return last;
  };
  const roll = async (seconds) => { for (let i = 0; i < Math.round(seconds * FPS); i++) await frame(); };
  /** Film until the page says so (or `max` seconds pass). */
  const until = async (js, max) => { for (let i = 0; i < max * FPS; i++) { await frame(); if (i % 3 === 0 && (await run(`return !!(${js})`))) return true; } return false; };
  const untilPoint = async (pt, max = 60) => { for (let i = 0; i < max * FPS && last.phase !== "ending"; i++) { await frame(); if (last.pt >= pt) return; } };
  const click = (selector, text) => run(`const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find(b => ${text ? `b.textContent === ${JSON.stringify(text)}` : "true"}); if (b) b.click(); return !!b`);
  const press = (key) => run(`document.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(key)}}))`);
  const D = (o) => run(`Object.assign(__film.D, ${o})`);
  const ahead = () => D("{aim: null, look: [0, 0], zoom: 1, auto: false, ease: 2.2}");

  // ------------------------------------------------------------------------------------------
  // Take 1: the title screen and Pip's briefing
  if (TAKES.includes("title")) {
    begin("title");
    await roll(9);
    mark("brief");
    await click(".title .btn.huge");
    // Pip's first card stays up for as long as Pip takes to say it in the video
    await roll(7.8);
    for (const [name, seconds] of [["brief2", 3.2], ["brief3", 1.5]]) { mark(name); await click(".title .brief .btn"); await roll(seconds); }
  }

  // ------------------------------------------------------------------------------------------
  // Take 2: the trip
  const good = Object.fromEntries(CLASSES.map((k) => [k, 0]));
  const shotOf = new Map();   // organelle id -> frame it was last photographed at
  /** Turn to one of `kind`, zoom to fill the square, hold still for a beat, click. */
  const snap = async (kind, { pickJs = "", hold = 9, least = 1.2, timeout = 4.5, after = 1.5, ease = 3 } = {}) => {
    if (last.film <= 0) return null;
    // not the same one twice in a row (unless the cell only has one of them)
    const recent = ONLY_ONE.includes(kind) ? [] : [...shotOf].filter(([, f]) => frames - f < 6 * FPS).map(([id]) => id);
    const id = await run(`const o = ${pickJs || `__film.pick(${JSON.stringify(kind)}, {not: ${JSON.stringify(recent)}, cone: ${ONLY_ONE.includes(kind) ? 1.8 : 1.3}})`}; if (!o) return 0; Object.assign(__film.D, {aim: o, look: null, auto: true, ease: ${ease}}); return o.id`);
    if (!id) return null;
    mark(`aim:${kind}`);
    const from = frames;
    let steady = 0;
    for (let i = 0; i < timeout * FPS && (steady < hold || i < least * FPS); i++) { await frame(); steady = last.err < 0.09 ? steady + 1 : 0; }
    const p = await run("const p = g.screen.shoot(); return p && {truth: p.truth, fill: +p.fill.toFixed(3), total: p.points.total, verdict: p.verdict, notes: p.notes}");
    if (!p) return null;
    shotOf.set(id, frames);
    if (p.truth && p.truth in good && p.fill >= 0.05) good[p.truth]++;
    mark(`shot:${kind}`, { got: p.truth, total: p.total, fill: p.fill });
    notes.push(`${String(frames).padStart(5)}  pt ${last.pt.toFixed(2)}  ${((frames - from) / FPS).toFixed(1)}s  ${kind} -> ${p.truth} fill ${p.fill} +${p.total} ${p.verdict} ${p.notes.join(" | ")}`);
    await roll(after);
    return p;
  };
  /** Photograph whatever Pip most needs that is in sight, until the submarine reaches `pt`. */
  const explore = async (pt, { only = CLASSES, each = 3, cap = {} } = {}) => {
    while (last.pt < pt && last.phase === "ride") {
      // the ones with the fewest photos first; of those, the ones there is only one of in the whole cell
      const need = (k) => good[k] - (ONLY_ONE.includes(k) ? 5 : 0);
      const want = only.filter((k) => good[k] < (cap[k] ?? (ONLY_ONE.includes(k) ? 3 : each))).sort((a, b) => need(a) - need(b));
      let p = null;
      if (last.film > 0) for (const kind of want) { p = await snap(kind); if (p) break; }
      if (!p) { await ahead(); await roll(0.5); }
    }
  };

  if (TAKES.includes("ride")) {
    begin("ride");
    if (TAKES.includes("title")) await click(".title .brief .btn"); else await run("g.startRide()");
    mark("launch");
    await ahead();
    await untilPoint(2.72);                                   // the swoop, the gate, the ions
    mark("inside");
    await D("{look: [0.5, 0.08], ease: 1.3}"); await roll(1.6);
    await D("{look: [-0.45, 0.12], ease: 1.3}"); await roll(1.8); // a look around; the power surge goes off ahead
    mark("lesson");
    await snap("mito", { hold: 20, least: 2.6, after: 2.6, ease: 2.2 });  // the first photo, taken slowly

    // sugar: three tosses at the nearest mitochondrion, then its picture while it is busy
    mark("sugar");
    const fedId = await run("const o = __film.pick('mito', {near: true}); if (!o) return 0; Object.assign(__film.D, {aim: o, look: null, auto: true, ease: 3}); return o.id");
    if (fedId) {
      await roll(1.3);
      for (let i = 0; i < 3; i++) { await run("g.screen.toss()"); mark("toss"); await roll(0.95); }
      await roll(0.5);
      await snap("mito", { pickJs: `g.cell.organelles.find(o => o.id === ${fedId})`, hold: 6, after: 2.4 });
    }
    // one of everything first, then seconds and thirds, so there is film left for the end of the trip
    // (the third mitochondrion is the one that splits in two, further on)
    const early = { each: 1, cap: { mito: 2, centriole: 2 } }, middle = { each: 2, cap: { mito: 2, centriole: 2 } }, late = { cap: { vacuole: 2, lysosome: 2 } };
    await explore(5.02, early);
    mark("convoy");
    await D("{aim: null, look: [0.1, 0.42], zoom: 1, auto: false, ease: 1.8}"); await roll(4.2);   // vesicles overhead
    await explore(6.45, early);

    mark("ping");
    await ahead(); await roll(0.6);
    await run("g.screen.ping()"); await roll(2.2);
    await explore(7.2, early);

    mark("chase");                                           // a lysosome runs down a scrap
    await D("{aim: g.cell.cast.chaser, look: null, zoom: 1.6, auto: false, ease: 2.6}"); await roll(3.6);
    await snap("lysosome", { pickJs: "g.cell.cast.chaser", hold: 5, after: 1.6 });
    await explore(8.3, early);

    mark("nucleus");
    await snap("nucleus", { hold: 14, least: 2, after: 2.2, ease: 2.2 });
    await explore(10.36, middle);
    mark("aster");                                           // the centrioles light up the cell skeleton
    await D("{aim: g.cell.organelles.find(o => o.kind === 'centriole'), look: null, zoom: 1.3, auto: false, ease: 2.4}"); await roll(2.6);
    await snap("centriole", { least: 1.4, after: 1.8 });
    await explore(11.56, middle);
    mark("volley");                                          // the Golgi ships a volley of packages
    await D("{aim: __film.pick('golgi', {near: true, cone: 1.8}), look: null, zoom: 1.2, auto: false, ease: 2.2}"); await roll(3.2);
    await snap("golgi", { least: 1.4, after: 1.8 });
    await explore(13.45, { each: 3, cap: { mito: 2, vacuole: 2, lysosome: 2 } });

    // the mitochondrion that splits in two: slow motion, and an action shot
    mark("split");
    await run("__film.key('KeyS')");
    await D("{aim: g.cell.cast.divider, look: null, zoom: 1.5, auto: false, ease: 2.4}");
    await untilPoint(13.56, 20); await roll(2.4);
    await snap("mito", { pickJs: "g.cell.cast.twins.find(o => o.group.visible) || g.cell.cast.divider", hold: 5, after: 2 });
    await run("__film.key('KeyS', false)");
    await explore(15.75, late);

    mark("current");
    await ahead();
    await untilPoint(17.5);
    mark("overlook");
    await D("{look: [0.35, -0.2], ease: 1.2}"); await untilPoint(17.86);
    mark("wave");
    await D("{look: [-0.4, -0.3], ease: 1.0}"); await roll(3.2);
    // the last of the film: whatever Pip is short of, then anything that is busy
    await explore(18.6);
    await explore(19.2, { each: 4 });
    mark("exit");
    await ahead();
    for (let i = 0; i < 40 * FPS && last.phase !== "ending"; i++) await frame();
    mark("ending");
    await until("document.querySelector('.lab .album')", 12);
    mark("lab");
    marks.good = good;
  }

  // ------------------------------------------------------------------------------------------
  // Take 3: the lab
  if (TAKES.includes("lab")) {
    if (!TAKES.includes("ride")) {
      // no trip was filmed: take three careful pictures of everything, off camera (as scripts/drive/play.cjs does)
      await run(`g.startRide(); g.step(6); g.screen.jump(3);
        const from = g.cell.uAt(2.6), to = g.cell.endU;
        for (const kind of ${JSON.stringify(CLASSES)}) {
          const os = g.cell.organelles.filter(o => o.kind === kind);
          for (let n = 0; n < 3; n++) {
            const o = os[n % os.length], spots = [];
            for (let i = 0; i <= 400; i++) { const u = from + (to - from) * i / 400; spots.push({u, d: g.cell.curve.getPointAt(u).distanceTo(o.centre)}); }
            spots.sort((a, b) => a.d - b.d);
            const spot = spots[Math.min(spots.length - 1, Math.floor(n / os.length) * 14)];
            g.screen.u = spot.u; g.screen.aimAt(o); g.screen.setZoom(Math.max(1, Math.min(3.6, spot.d / (o.radius * 2.3))));
            g.step(0.7); g.screen.aimAt(o); g.step(0.05); g.screen.shoot();
          }
        }
        g.screen.finish();`);
      begin("lab");
      await until("document.querySelector('.lab .album')", 12);
      frames = 0; take.frames = 0;
    } else begin("lab");

    mark("album");
    await roll(4.5);
    mark("sort");
    await click(".lab .btn", "Feed Pip");
    await roll(2.6);
    const truths = await run("return g.screen.photos.map(p => p.truth)");
    for (let i = 0; i < truths.length; i++) {
      const k = CLASSES.indexOf(truths[i]);
      await press(k >= 0 ? String(k + 1) : "x");
      mark("fed");
      await roll(i < 4 ? 1.15 : i < 8 ? 0.6 : 0.3);
    }
    mark("full");
    await roll(2.8);
    mark("train");
    await press("Enter");
    const trained = await until("[...document.querySelectorAll('.lab .btn')].some(b => b.textContent === 'Start the test') || document.querySelector('.lab h2')?.textContent === 'Training hit a snag'", 240);
    mark("trained");
    marks.practice = await run("return document.querySelector('.lab .legend')?.textContent ?? null");
    await roll(3);
    if (trained) {
      mark("test");
      await press("Enter");
      await until("document.querySelector('.lab .grade')", 60);
      mark("report");
      await roll(6);
      // read down the report card
      mark("scroll");
      for (let i = 0; i < 3.5 * FPS; i++) { await run("const d = document.querySelector('.lab .desk'); d.scrollTop += (d.scrollHeight - d.clientHeight) / 105"); await frame(); }
      await roll(3);
      marks.answers = await run("return g.screen.answers.map(a => a.shot.kind + (a.shot.hard ? '*' : '') + '>' + a.guess + (a.right ? '' : ' X'))");
      marks.right = await run("return g.screen.answers.filter(a => a.right).length + ' of ' + g.screen.answers.length");
    }
  }

  fs.writeFileSync(path.join(out, "marks.json"), JSON.stringify(marks, null, 1));
  return { takes: Object.fromEntries(Object.entries(marks.takes).map(([k, v]) => [k, v.frames])), good: marks.good, right: marks.right, answers: marks.answers, notes, errors: logs.filter((l) => /error|Uncaught|TypeError|Refused|violat/i.test(l)).slice(0, 10) };
};
