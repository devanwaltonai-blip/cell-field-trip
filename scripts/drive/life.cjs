// The cell's own goings-on, up close. electron . --drive scripts/drive/life.cjs --out shots
module.exports = async ({ run, shot, logs }) => {
  const info = {};
  await run("g.startRide(); g.step(6); g.screen.jump(8.4); g.step(0.5)");
  // a signal from outside, part way in and then just after it lands on the nucleus
  await run("const n = g.cell.organelles.find(o => o.kind === 'nucleus'); g.screen.aimAt(n); g.cell.life.signal.t = -0.03; g.step(1.7); const s = g.cell.life.signal; g.screen.look(g.screen.yaw - 0.5, g.screen.pitch)");
  await shot("life-signal-1");
  info.signal = await run("g.step(1.6); const n = g.cell.organelles.find(o => o.kind === 'nucleus'); g.screen.aimAt(n); g.step(0.1); return n.special || null");
  await shot("life-signal-2");
  // a ribosome spinning out a protein
  await run(`const o = g.cell.organelles.filter(o => o.kind === 'ribosome')[2]; let best = null;
    for (let i = 0; i <= 500; i++) { const u = g.cell.uAt(2.6) + (g.cell.endU - g.cell.uAt(2.6)) * i / 500, d = g.cell.curve.getPointAt(u).distanceTo(o.centre); if (!best || d < best.d) best = {d, u}; }
    g.screen.u = best.u; g.screen.aimAt(o); g.screen.setZoom(3.2); g.step(4.6); g.screen.aimAt(o); g.step(0.05)`);
  await shot("life-chain");
  info.pace = await run("return [3, 5, 7, 9, 10, 12, 14, 16, 18].map(i => +g.cell.pace(g.cell.uAt(i)).toFixed(2))");
  info.length = await run("return Math.round(g.cell.length)");
  info.errors = logs.filter(l => /error|Uncaught|TypeError/i.test(l)).slice(0, 8);
  return info;
};
