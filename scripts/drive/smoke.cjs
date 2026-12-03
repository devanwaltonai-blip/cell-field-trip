// One short game from start to finish, to check a packaged copy of the app: the title screen comes up,
// the cell is drawn, a photo of each organelle is taken, Pip's vision model loads from inside the app,
// Pip trains on the photos and sits the test. Run by "npm run smoke". It fails (and says why) if any
// step does not happen; it does not mind what score Pip gets.
module.exports = async ({ run, sleep, logs }) => {
  const CLASSES = ["nucleus", "mito", "rougher", "smoother", "golgi", "lysosome", "centriole", "vacuole"];
  const press = (key) => run(`document.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(key)}}))`);
  const click = (label) => run(`const b = [...document.querySelectorAll('.lab .btn')].find(b => b.textContent === ${JSON.stringify(label)}); if (b) b.click(); return !!b`);
  const until = async (what, js, seconds) => {
    for (let i = 0; i < seconds * 4; i++) { if (await run(`return !!(${js})`)) return; await sleep(250); }
    throw Error(`${what} (waited ${seconds} s)`);
  };
  const info = {};

  await until("the title screen never appeared", "document.querySelector('.title .btn.huge')", 30);
  info.graphics = await run("const gl = g.gfx.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'");

  // the trip: one careful photo of each kind
  info.photos = await run(`
    g.startRide(); g.step(6); g.screen.jump(3);
    const from = g.cell.uAt(2.6), to = g.cell.endU, taken = [];
    for (const kind of ${JSON.stringify(CLASSES)}) {
      const o = g.cell.organelles.find(o => o.kind === kind);
      let spot = {u: from, d: Infinity};
      for (let i = 0; i <= 400; i++) { const u = from + (to - from) * i / 400, d = g.cell.curve.getPointAt(u).distanceTo(o.centre); if (d < spot.d) spot = {u, d}; }
      g.screen.u = spot.u; g.screen.aimAt(o);
      g.screen.setZoom(Math.max(1, Math.min(3.6, spot.d / (o.radius * 2.3))));
      g.step(0.7); g.screen.aimAt(o); g.step(0.05);
      const p = g.screen.shoot();
      if (p) taken.push(p.truth);
    }
    g.screen.finish();
    return taken;`);
  if (info.photos.length < 6) throw Error(`Only ${info.photos.length} photos were taken.`);

  // the lab: name them truthfully, train, test
  await until("the photo album never appeared", "document.querySelector('.lab .album')", 60);
  await click("Feed Pip");
  for (const truth of await run("return g.screen.photos.map(p => p.truth)")) { const k = CLASSES.indexOf(truth); await press(k >= 0 ? String(k + 1) : "x"); }
  await press("Enter");
  await until("Pip never finished training", "[...document.querySelectorAll('.lab .btn')].some(b => b.textContent === 'Start the test') || document.querySelector('.lab h2')?.textContent === 'Training hit a snag'", 420);
  const snag = await run("return document.querySelector('.lab h2')?.textContent === 'Training hit a snag' ? document.querySelector('.lab .lead')?.textContent : null");
  if (snag) throw Error(`Training hit a snag: ${snag}`);
  await press("Enter");
  await until("the report card never appeared", "document.querySelector('.lab .grade')", 180);
  info.test = await run("return g.screen.answers.filter(a => a.right).length + ' of ' + g.screen.answers.length");

  info.errors = logs.filter((l) => /Uncaught|TypeError|ReferenceError|Refused to|violat/i.test(l)).slice(0, 10);
  if (info.errors.length) throw Error("The page reported errors:\n" + info.errors.join("\n"));
  info.ok = true;
  return info;
};
