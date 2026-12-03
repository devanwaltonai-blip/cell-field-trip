// Runs inside the game's page while it is being filmed (capture.cjs injects it).
//
// Filming takes far longer than a thirtieth of a second per frame, so nothing in the page may run
// on the real clock. This file gives the page a clock that moves only when a frame is taken:
//   - the game itself:      g.advance(dt), one frame exactly dt long
//   - timers:               setTimeout of 20 ms or more waits on the film clock (shorter ones are
//                           left alone: they are the vision model handing the thread back)
//   - CSS:                  every animation and transition is paused and moved along by hand
// It also holds the "camera operator": something that turns the view toward a part of the cell
// and zooms the way a hand on a mouse would, instead of snapping there.
(() => {
  const g = window.__cft, FPS = 30;
  g.hold = true;

  // ------------------------------------------------------------------------------------------
  // The clock
  let now = performance.now(), ids = 1e9;
  const queue = [], realSet = window.setTimeout.bind(window), realClear = window.clearTimeout.bind(window), seen = new WeakSet();
  performance.now = () => now;
  window.setTimeout = (fn, ms = 0, ...args) => {
    if (!(ms >= 20)) return realSet(fn, ms, ...args);
    queue.push({id: ++ids, at: now + ms, fn, args});
    return ids;
  };
  window.clearTimeout = id => { const i = queue.findIndex(t => t.id === id); if (i >= 0) queue.splice(i, 1); else realClear(id); };
  function clock(ms) {
    now += ms;
    for (let guard = 0; guard < 500; guard++) {
      let k = -1;
      for (let i = 0; i < queue.length; i++) if (queue[i].at <= now && (k < 0 || queue[i].at < queue[k].at)) k = i;
      if (k < 0) break;
      const [t] = queue.splice(k, 1);
      try { t.fn(...t.args); } catch (error) { console.error(error); }
    }
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished') continue;
      const first = !seen.has(a);
      seen.add(a);
      if (a.playState !== 'paused') a.pause();
      const t = first ? ms : Number(a.currentTime ?? 0) + ms, end = a.effect ? Number(a.effect.getComputedTiming().endTime) : Infinity;
      if (t >= end) a.finish(); else a.currentTime = t;
    }
  }

  // ------------------------------------------------------------------------------------------
  // The camera operator
  /** aim: an organelle to follow. look: [yaw, pitch] to settle on. zoom: zoom to ease to. auto: zoom to fill the square. */
  const D = {aim: null, look: null, zoom: 0, auto: false, ease: 3};
  /** What was being followed last frame, and where it was: a moving target is led, not chased. */
  const was = {aim: null, yaw: 0, pitch: 0};
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function bearing(p) {
    const eye = g.gfx.camera.position, sub = g.cell.sub, x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z;
    return {yaw: wrap(Math.atan2(-x, -z) - sub.rotation.y), pitch: Math.atan2(y, Math.hypot(x, z)) - sub.rotation.x, dist: Math.hypot(x, y, z)};
  }
  /** Is another part of the cell in front of this one? (The same test the game's scanner makes.) */
  function blocked(o, dist) {
    const eye = g.gfx.camera.position, dx = (o.centre.x - eye.x) / dist, dy = (o.centre.y - eye.y) / dist, dz = (o.centre.z - eye.z) / dist;
    for (const p of g.cell.organelles) {
      if (p === o || !p.group.visible || (p.radius < o.radius * 0.3 && dist < o.radius * 6)) continue;   // a speck in front of a giant is not in the way
      const x = p.centre.x - eye.x, y = p.centre.y - eye.y, z = p.centre.z - eye.z, along = x * dx + y * dy + z * dz;
      if (along < 1 || along > dist - o.radius * 0.4) continue;
      const reach = p.radius * 0.95;
      if (x * x + y * y + z * z - along * along < reach * reach) return true;
    }
    return false;
  }
  /** How much room to leave around a part: the zoom that fills the square with it from `dist` away. */
  const FILL = 2.6;
  // near enough to fill the square at full zoom, far enough to fit in it with no zoom at all
  const fits = (o, dist) => dist > o.radius * 1.65 && dist < o.radius * FILL * 3.6 * 1.1;
  /** The best one of a kind to photograph right now: in front, in range, nothing in the way. */
  function pick(kind, {cone = 1.3, not = [], near = false} = {}) {
    let best = null, bestScore = Infinity;
    for (const o of g.cell.organelles) {
      if (o.kind !== kind || !o.group.visible || not.includes(o.id)) continue;
      const b = bearing(o.centre);
      if (Math.abs(b.yaw) > cone || Math.abs(b.pitch) > 0.95 || !fits(o, b.dist) || blocked(o, b.dist)) continue;
      const score = near ? b.dist : b.dist * (1 + Math.abs(b.yaw) * 0.6) - (o.special ? 12 : 0);
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  }
  function direct(dt) {
    const s = g.screen;
    if (!s || typeof s.look !== 'function' || s.phase !== 'ride') return 9;
    let ty = null, tp = 0, err = 0;
    if (D.aim) {
      const b = bearing(D.aim.centre);
      ty = b.yaw; tp = b.pitch;
      if (D.auto) D.zoom = Math.max(1, Math.min(3.6, b.dist / (D.aim.radius * FILL)));
    } else if (D.look) { ty = D.look[0]; tp = D.look[1]; }
    if (ty !== null) {
      const k = 1 - Math.exp(-dt * D.ease), dy = wrap(ty - s.yaw), dp = tp - s.pitch;
      const same = !!D.aim && was.aim === D.aim, vy = same ? wrap(ty - was.yaw) : 0, vp = same ? tp - was.pitch : 0;
      was.aim = D.aim; was.yaw = ty; was.pitch = tp;
      s.look(s.yaw + dy * k + vy, s.pitch + dp * k + vp);
      err = Math.hypot(dy, dp) * (1 - k) * s.zoom / 0.43;                    // as a share of the square
    }
    if (D.zoom) {
      s.zoomGoal = Math.max(1, Math.min(3.6, s.zoomGoal + (D.zoom - s.zoomGoal) * (1 - Math.exp(-dt * 2.4))));
      err = Math.max(err, Math.abs(D.zoom - s.zoom) / D.zoom * 0.6);
    }
    return err;
  }

  /** One frame of film. */
  function step(dt = 1 / FPS) {
    const err = direct(dt);
    g.advance(dt);
    clock(dt * 1000);
    const s = g.screen, riding = !!s && typeof s.look === 'function';
    return {err, pt: riding ? +g.cell.pointAt(s.u).toFixed(3) : -1, phase: riding ? s.phase : '', film: riding ? s.film : -1};
  }
  const key = (code, down = true, k = '') => document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {code, key: k || code}));

  window.__film = {D, step, pick, bearing, key, clock};
})();
