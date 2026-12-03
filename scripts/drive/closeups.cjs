// A close look at one of each part, then the toys. electron . --drive scripts/drive/closeups.cjs --out shots
module.exports = async ({ run, shot, logs }) => {
  const info = { models: {}, reactions: {} };
  await run("g.startRide(); g.step(6); g.screen.jump(3); g.step(0.2)");
  const aim = kind => `
    const os = g.cell.organelles.filter(o => o.kind === '${kind}'), from = g.cell.uAt(2.6), to = g.cell.endU;
    let best = null;
    for (const o of os) for (let i = 0; i <= 500; i++) { const u = from + (to - from) * i / 500, d = g.cell.curve.getPointAt(u).distanceTo(o.centre); if (!best || d < best.d) best = {d, u, o}; }
    g.screen.u = best.u; g.screen.aimAt(best.o);
    g.screen.setZoom(Math.max(1, Math.min(3.6, best.d / (best.o.radius * 2.6)))); g.step(0.5); g.screen.aimAt(best.o); g.step(0.05);`;
  for (const kind of ["mito", "nucleus", "rougher", "smoother", "golgi", "lysosome", "centriole", "vacuole", "motor", "ribosome"]) {
    info.models[kind] = await run(`${aim(kind)} return {distance: Math.round(best.d), radius: Math.round(best.o.radius), triangles: best.o.model.triangles};`);
    await shot(`close-${kind}`);
  }
  // the toys: sugar for the hungry ones, a ping for the rest
  for (const kind of ["mito", "lysosome", "vacuole"]) {
    info.reactions[kind] = await run(`${aim(kind)} g.screen.toss(); g.step(0.5); g.screen.toss(); g.step(0.5); g.screen.toss(); g.step(1.3); g.screen.aimAt(best.o); g.step(0.05); return {fed: best.o.fed, special: best.o.special || null};`);
    await shot(`react-${kind}`);
    info.reactions[kind].photo = await run("const p = g.screen.shoot(); return p && {truth: p.truth, total: p.points.total, notes: p.notes};");
  }
  for (const kind of ["nucleus", "golgi", "centriole"]) {
    info.reactions[kind] = await run(`${aim(kind)} g.step(5); g.screen.ping(); g.step(1.6); g.screen.aimAt(best.o); g.step(0.05); return {special: best.o.special || null};`);
    await shot(`react-${kind}`);
  }
  info.wrong = await run(`${aim("nucleus")} g.screen.toss(); g.step(1.5); return {fed: best.o.fed, special: best.o.special || null};`);
  info.triangles = await run("return Math.round(g.cell.triangles)");
  info.all = await run("const t = {}; for (const o of g.cell.organelles) t[o.kind] = (t[o.kind] || 0) + o.model.triangles; return t");
  info.points = await run("return g.screen.points");
  info.errors = logs.filter(l => /error|Uncaught|TypeError/i.test(l)).slice(0, 8);
  return info;
};
