// The set pieces, one screenshot each, played at the ride's own pace. electron . --drive scripts/drive/show.cjs --out shots
module.exports = async ({ run, shot, logs }) => {
  const info = { at: {} };
  const until = pt => run(`let n = 0; while (g.cell.pointAt(g.screen.u) < ${pt} && n++ < 4000) g.step(0.1); return +g.screen.clock.toFixed(1)`);
  const aim = pick => run(`const o = ${pick}; if (o) { g.screen.aimAt(o); g.step(0.05); } return o ? (o.special || null) : 'nobody'`);
  await run("g.startRide(); g.step(0.4)");
  await shot("show-00-opening");
  await run("g.step(2.6)"); await shot("show-01-swoop");
  info.at.gate = await until(1.75); await shot("show-02-gate");
  await until(2.95); await run("g.step(0.45)"); info.surge = await aim("g.cell.organelles.filter(o => o.kind === 'mito' && o.idle === 'Power surge!')[0]"); await run("g.screen.look(0, 0); g.step(0.05)"); await shot("show-03-surge");
  await until(5.0); await run("g.step(3.2); g.screen.look(0, 0.25); g.step(0.1)"); await shot("show-04-convoy");
  await until(7.15); await run("g.step(3.3)"); await aim("g.cell.cast.chaser"); await shot("show-05-chase");
  await run("g.step(1.4)"); info.caught = await aim("g.cell.cast.chaser");
  info.at.nucleus = await until(8.5); info.nucleus = await aim("g.cell.organelles.find(o => o.kind === 'nucleus')"); await shot("show-06-signal");
  await until(10.35); await run("g.step(1.1)"); info.aster = await aim("g.cell.organelles.find(o => o.kind === 'centriole')"); await shot("show-07-aster");
  await until(11.55); await run("g.step(2.6); g.screen.look(0.55, 0.35); g.step(0.1)"); await shot("show-08-volley");
  await until(13.55); await run("g.step(1.5)"); await aim("g.cell.cast.divider"); await shot("show-09-stretch");
  await run("g.step(1.3)"); info.split = await aim("g.cell.cast.twins[0]"); await shot("show-10-split");
  info.photo = await run("const p = g.screen.shoot(); return p && {truth: p.truth, total: p.points.total, notes: p.notes}");
  info.at.current = await until(16.5); await run("g.screen.look(0, 0)"); await shot("show-11-current");
  info.speed = await run("return +g.screen.speed.toFixed(1)");
  await until(17.8); await run("g.step(2.3); g.screen.look(0.4, -0.5); g.step(0.1)"); await shot("show-12-wave");
  info.busy = await run("return g.cell.organelles.filter(o => o.excite > 0).length");
  info.at.exit = await until(20.2); await run("g.screen.look(0, 0)"); await shot("show-13-exit");
  info.film = await run("return g.screen.film");
  info.errors = logs.filter(l => /error|Uncaught|TypeError/i.test(l)).slice(0, 8);
  return info;
};
