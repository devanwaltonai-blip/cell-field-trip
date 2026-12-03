// Where a frame's time goes. electron . --drive scripts/drive/prof.cjs --out shots
module.exports = async ({ run }) => {
  const info = { size: await run("return [innerWidth, innerHeight, devicePixelRatio, g.gfx.renderer.getPixelRatio()]"), at: {} };
  await run("g.startRide(); g.step(2.5)");
  if (process.env.CFT_FINE) await run("g.cell.detail(0)");
  const stops = [0.6, 2.2, 5, 7.4, 8.6, 11.2, 13.4, 15.5, 17, 19];
  for (const q of (process.env.CFT_TIERS || "high").split(",")) {
    await run(`g.gfx.setQuality("${q}"); g.step(0.2)`);
    const rows = info.at[q] = {};
    for (const s of stops) {
      await run(`g.screen.jump(${s}); g.screen.look(${s % 2 < 1 ? 0.6 : -0.6}, 0); g.step(0.4)`);
      rows[s] = await run(`
        const r = g.gfx.renderer, gl = r.getContext(), px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        r.info.autoReset = false; r.info.reset(); g.gfx.render(1 / 60); const calls = r.info.render.calls, tris = r.info.render.triangles; r.info.autoReset = true;
        let draw = 99, cpu = 99, t;
        for (let b = 0; b < 6; b++) { done(); t = performance.now(); for (let i = 0; i < 25; i++) g.gfx.render(1 / 60); done(); draw = Math.min(draw, (performance.now() - t) / 25); }
        for (let b = 0; b < 6; b++) { t = performance.now(); for (let i = 0; i < 25; i++) g.gfx.render(1 / 60); cpu = Math.min(cpu, (performance.now() - t) / 25); }
        t = performance.now(); for (let i = 0; i < 90; i++) g.tick(1 / 60); const script = (performance.now() - t) / 90;
        let fill = 99; g.gfx.forceRatio = 3; g.gfx.resize();
        for (let b = 0; b < 5; b++) { done(); t = performance.now(); for (let i = 0; i < 12; i++) g.gfx.render(1 / 60); done(); fill = Math.min(fill, (performance.now() - t) / 12); }
        g.gfx.forceRatio = 0; g.gfx.resize();
        return {calls, tris, draw: +draw.toFixed(2), submit: +cpu.toFixed(2), script: +script.toFixed(3), fill: +fill.toFixed(2)}`);
    }
  }
  return info;
};
