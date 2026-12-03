// Screenshots along the ride, for judging the look. electron . --drive scripts/drive/tour.cjs --out shots
module.exports = async ({ run, shot }) => {
  const info = {};
  await run("g.step(1)");
  await shot("00-title");
  info.triangles = await run("return Math.round(g.cell.triangles)");
  info.organelles = await run("return g.cell.organelles.length");
    await run("g.startRide(); g.step(2.5)");
  await shot("01-launch");
  const stops = [2.2, 3.2, 4, 5, 6, 7, 8.6, 10, 11.2, 12, 13, 14, 15.5, 17, 18.5, 20];
  info.ms = {};
  for (const s of stops) {
    await run(`g.screen.jump(${s}); g.screen.look(${s % 2 < 1 ? 0.6 : -0.6}, 0); g.step(0.4)`);
    await shot(`ride-${String(s).padStart(4, "0")}`);
    // real cost of a frame here: draw 40 and wait for the graphics card to finish
    info.ms[s] = await run("const gl = g.gfx.renderer.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 40; i++) g.gfx.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return +((performance.now() - t) / 40).toFixed(2)");
  }
  info.quality = await run("return g.gfx.quality");
  info.calls = await run("return g.gfx.renderer.info.render.calls");
  return info;
};
