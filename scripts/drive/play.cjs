// A whole game, twice: once as a careful photographer, once as a careless one, to check that the robot's
// test score follows the photos. electron . --drive scripts/drive/play.cjs --out shots
module.exports = async ({ run, shot, sleep, logs }) => {
  const info = {};
  const CLASSES = ["nucleus", "mito", "rougher", "smoother", "golgi", "lysosome", "centriole", "vacuole"];
  const press = key => run(`document.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(key)}}))`);
  const click = label => run(`const b = [...document.querySelectorAll('.lab .btn')].find(b => b.textContent === ${JSON.stringify(label)}); if (b) b.click(); return !!b`);
  const until = async (js, seconds) => { for (let i = 0; i < seconds * 4; i++) { if (await run(`return !!(${js})`)) return true; await sleep(250); } return false; };

  // take pictures: `per` of each kind in `kinds`, zoomed to fill the square when `careful`
  const ride = (kinds, per, careful) => run(`
    g.startRide(); g.step(6); g.screen.jump(3);
    const from = g.cell.uAt(2.6), to = g.cell.endU, taken = [];
    for (const kind of ${JSON.stringify(kinds)}) {
      const os = g.cell.organelles.filter(o => o.kind === kind);
      for (let n = 0; n < ${per}; n++) {
        const o = os[n % os.length];
        // the n-th nearest stretch of rail to this one
        const spots = [];
        for (let i = 0; i <= 400; i++) { const u = from + (to - from) * i / 400; spots.push({u, d: g.cell.curve.getPointAt(u).distanceTo(o.centre)}); }
        spots.sort((a, b) => a.d - b.d);
        const spot = spots[Math.min(spots.length - 1, Math.floor(n / os.length) * 14 + (${careful} ? 0 : 60))];
        g.screen.u = spot.u; g.screen.aimAt(o);
        g.screen.setZoom(${careful} ? Math.max(1, Math.min(3.6, spot.d / (o.radius * 2.3))) : 1);
        g.step(0.7); g.screen.aimAt(o);
        if (!${careful}) g.screen.look(g.screen.yaw + 0.22, g.screen.pitch + 0.1);
        g.step(0.05);
        const p = g.screen.shoot();
        if (p) taken.push({want: kind, got: p.truth, fill: +p.fill.toFixed(3), points: p.points.total});
      }
    }
    const out = {photos: taken.length, points: g.screen.points, hits: taken.filter(t => t.want === t.got).length, fill: +(taken.reduce((s, t) => s + t.fill, 0) / taken.length).toFixed(3)};
    g.screen.finish();
    return out;`);

  const lab = async (name, mislabel) => {
    const result = {};
    await until("document.querySelector('.lab .album')", 20);
    if (name === "good") { await run("const s = document.createElement('div'); s.id = 'sheet'; s.style.cssText = 'position:fixed;inset:0;z-index:99;background:#111;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:4px'; for (const t of g.screen.tests) { const i = new Image(); i.src = t.url; i.style.cssText = 'width:100%;height:100%;object-fit:contain'; i.title = t.kind; s.append(i); } document.body.append(s)"); await sleep(400); await shot("tests"); await run("document.getElementById('sheet').remove()"); }
    await shot(`${name}-1-album`);
    await click("Feed Pip");
    const truths = await run("return g.screen.photos.map(p => p.truth)");
    for (let i = 0; i < truths.length; i++) {
      let k = CLASSES.indexOf(truths[i]);
      if (mislabel && i % 3 === 0 && k >= 0) k = (k + 3) % CLASSES.length;
      if (i === 1) await shot(`${name}-2-sort`);
      await press(k >= 0 ? String(k + 1) : "x");
    }
    await shot(`${name}-3-fed`);
    await press("Enter");
    await sleep(1500);
    await shot(`${name}-4-training`);
    result.trained = await until("[...document.querySelectorAll('.lab .btn')].some(b => b.textContent === 'Start the test') || document.querySelector('.lab h2')?.textContent === 'Training hit a snag'", 180);
    result.snag = await run("return document.querySelector('.lab h2')?.textContent === 'Training hit a snag' ? document.querySelector('.lab .lead')?.textContent : null");
    await shot(`${name}-5-trained`);
    if (result.snag) return result;
    await press("Enter");
    await sleep(600);
    await shot(`${name}-6-test`);
    await until("document.querySelector('.lab .grade')", 30);
    await sleep(1200);
    await shot(`${name}-7-report`);
    result.answers = await run("return g.screen.answers.map(a => a.shot.kind + (a.shot.hard ? '*' : '') + '>' + a.guess + (a.right ? '' : ' X'))");
    result.right = await run("return g.screen.answers.filter(a => a.right).length + ' of ' + g.screen.answers.length");
    return result;
  };

  info.gpu = await run("const gl = g.gfx.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'");
  // real frames for a few seconds: the frame rate as the screen sees it (capped by the display)
  await run("g.startRide()"); await sleep(9000);
  info.live = await run("return {fps: Math.round(g.gfx.fps), quality: g.gfx.quality, u: +g.screen.u.toFixed(3)}");
  await shot("live");
  info.good = {ride: await ride(CLASSES, 3, true)};
  Object.assign(info.good, await lab("good", false));
  if (process.env.CFT_QUICK) { info.errors = logs.filter(l => /error|Uncaught|TypeError|Refused|violat/i.test(l)).slice(0, 10); return info; }
  await click("Dive again");
  info.sloppy = {ride: await ride(CLASSES, 1, false)};
  Object.assign(info.sloppy, await lab("sloppy", true));
  await click("Dive again");
  info.half = {ride: await ride(CLASSES.slice(0, 4), 2, true)};
  Object.assign(info.half, await lab("half", false));
  info.errors = logs.filter(l => /error|Uncaught|TypeError|Refused|violat/i.test(l)).slice(0, 10);
  return info;
};
