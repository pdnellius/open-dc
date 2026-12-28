// The crowd: where people are and what they do. Simulation in src/workers/simpeds.js, bodies from src/models/avatar.js.
import { G } from '../core/shading.js';
import { loadDCB } from '../core/dcb.js';
import { loadSignals } from '../core/signalclock.js';
import { makeCrowd, randomLook, CLIPS, PERIOD, STRIDE } from '../models/avatar.js';
import { Walks, People, MODE } from '../workers/simpeds.js';
import { ll } from '../core/frame.js';
const { sin, cos, abs, min, max, hypot, PI, atan2, exp } = Math, RID = 48; const rng = s => () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
// what visitors look at
const SIGHTS = [[0, 0], [...ll(-77.0502, 38.8893)], [...ll(-77.0365, 38.8976)], [...ll(-77.0091, 38.8899)], [...ll(-77.0365, 38.8814)], [...ll(-77.0259, 38.8888)], [...ll(-77.0260, 38.8913)], [...ll(-77.0199, 38.8913)], [...ll(-77.0199, 38.8882)], [...ll(-77.0045, 38.8906)], [...ll(-77.0443, 38.8862)], [...ll(-77.0405, 38.8894)]];
// where they stand about: [box or ring, how many, what they face, what some turn to instead]
const GATHER = [[{ box: [-190, -1031, -35, -1019] }, 34, -112, -945], [{ ring: [0, 2, 22, 33] }, 26, 0, 2], [{ box: [-1204, -12, -1184, 46] }, 22, -1290, 17, [-900, 5]], [{ box: [-440, -14, -426, 20] }, 9, -458, 5], [{ box: [-497, -9, -485, 20] }, 7, -458, 5], [{ box: [1920, -20, 1938, -6] }, 7, 2270, -20],
  [{ box: [2322, -60, 2341, 70] }, 16, 2270, -20], [{ box: [-148, 815, -76, 836] }, 20, -112, 900, [-112, 0]], [{ box: [-142, -627, -82, -621] }, 14, -112, -905], [{ box: [2549, -143, 2565, -107] }, 11, 2640, -125], [{ ring: [-782, 361, 6, 14] }, 12, -782, 361]];
// shirts of the school parties at the gathering places above
const SCHOOL = { 0: 0x2f63a8, 2: 0xb8472f, 7: 0x3f7d58, 8: 0xc99a2e };
export default { name: 'peds', busy: true, shown: true, cost: 0,
  setSurface(v) { this.shown = v; if (this.crowd) { this.crowd.visible = v; for (const m of this.crowd.meshes) m.visible = v; } },
  async init(app) { this.app = app; if (app.params.has('veh')) { this.busy = false; return; } this.load(app).catch(e => console.error('peds', e)).finally(() => { this.busy = false; }); },
  async load(app) {
    const T = app.byName.traffic, [d, sg] = await Promise.all([loadDCB('data/peds.bin'), loadSignals()]); if (!d) return; for (let i = 0; T?.busy && i < 600; i++) await new Promise(r => setTimeout(r, 30));
    this.W = new Walks(d, sg, T?.R); const cap = this.cap = Math.round(430 * min(1.3, max(.4, app.quality.crowd || 1))); this.rand = rng(app.shot ? 99 : (Date.now() & 0xffff) + 7); this.rl = rng(5);
    const S = this.S = new People(this.W, { max: cap, rand: this.rand, cars: T?.S }); if (T?.S) T.S.peds = S; app.traffic.people = S; this.crowd = makeCrowd(app, cap + RID, { near: 20, far: 150 }); this.crowd.count = cap + RID; for (let i = 0; i < cap + RID; i++) this.crowd.hide(i); this.rid = new Int32Array(RID).fill(-1);
    for (const [o, count, gx, gz, alt] of GATHER) S.addGather({ ...o, count, gx, gz, alt });
    S.onspawn = p => { p.fresh = true; }; S.onsit = p => { p.fresh = true; }; S.gaze = p => { let b = null, m = 700; for (const s of SIGHTS) { const q = hypot(s[0] - p.x, s[1] - p.z); if (q < m && q > 12) { m = q; b = s; } } return b && p.clip !== 'phone' ? atan2(b[0] - p.x, b[1] - p.z) + (p.seed - .5) * .5 : p.yaw + (p.seed - .5) * 2.4; };
    this.tick = 0; this.cx = this.cz = 1e9; app.on('quality', q => { this.q = q; });
  },
  hours() { const h = this.app.sky.hour, g = (c, w) => exp(-(((h - c + 36) % 24 - 12) ** 2) / (2 * w * w)), wet = 1 - .45 * min(1, G.uWet.value), cold = G.uSeason.value < .5 ? .75 : 1; return [(g(12.6, 1.5) * 1.15 + g(8.6, 1.0) * .95 + g(17.5, 1.2) + g(14.5, 3) * .45) * wet, (.10 + g(12.7, 1.3) * .8 + g(19.6, 2.4) * 1.15 + g(15, 3) * .4 + g(23, 1.5) * .35) * wet, (g(13.6, 3.3) * 1.35 + g(19, 2) * .45 + .02) * wet * cold]; },
  dress(p) { const c = this.crowd, w = this.W.w, e = p.e * 3, r = this.rand(), tour = w[e + 2], off = w[e], place = p.kid ? 'kid' : p.jog ? 'jogger' : tour > off && r < .8 ? 'mall' : off > 90 && r < .62 && this.app.sky.hour > 7 && this.app.sky.hour < 19.5 ? 'office' : 'street'; const day = this.app.sky.hour > 8 && this.app.sky.hour < 18, party = p.g >= 0 && SCHOOL[p.g] && day && p.seed < .62; // a school party in matching shirts at some of the sights, a ranger near by, crews on the streets
    const pl = party ? p.seed < .06 ? 'mall' : 'school' : p.g >= 0 && p.seed > .965 && day ? 'ranger' : place === 'street' && day && !p.follow && p.seed > .93 && p.seed < .955 ? 'worker' : place, k = randomLook(this.rand, { place: pl, group: SCHOOL[p.g] || undefined, season: Math.round(G.uSeason.value) }); c.look(p.i, k); p.k = k.scale || 1; p.lk = k; if (p.kid) p.side *= .9;
    // how this one walks and stands
    const h = (p.seed * 57.3) % 1, u = (p.seed * 131.7) % 1, bag = /brief|tote/.test(k.gear), free = !k.kid && !p.kid && !k.old && pl !== 'school' && pl !== 'ranger'; p.gait = p.kid || pl === 'school' ? 'walk' : free && !bag && h < .11 ? 'walkPhone' : free && h > .91 ? 'walkCup' : k.gait || 'walk'; p.rest = p.gait === 'walkPhone' ? 'phone' : p.gait === 'walkCup' ? 'standCup' : /pack/.test(k.gear) && u < .45 ? 'straps' : k.fem ? u < .72 ? 'idleF' : 'cross' : u < .35 ? 'pocket' : u < .55 ? 'cross' : 'idle'; if (k.old) p.sp *= .74; else if (p.gait === 'walkBrisk') p.sp *= 1.14; else if (p.gait === 'walkPhone') p.sp *= .88; },
  /** what the body does for what the simulation says */
  still(q) { const c = q.mode === MODE.stand ? q.clip : q.mode === MODE.wait && q.seed > .72 ? 'phone' : 'idle', u = (q.seed * 91.3) % 1; return c === 'idle' ? q.rest || 'idle' : c === 'talk' ? u < .5 ? 'talk' : 'listen' : c === 'photo' ? u < .22 && !q.kid ? 'selfie' : 'photo' : c === 'look' ? u < .40 ? 'look' : u < .58 ? 'point' : q.rest === 'phone' ? 'look' : q.rest || 'look' : c; },
  settle(x, z) { const S = this.S; for (const p of S.P) if (p.on) S.kill(p); S.ax = 1e9; S.onX.clear(); const t = G.uTime.value, c = S.cars; S.populate(x, z, null, true); S.cars = null; for (let i = 0; i < 150; i++) S.step(1 / 20, t - (150 - i) / 20); S.cars = c; S.populate(x, z, null, true); },
  footY(x, z, hint) {
    const ground = this.app.groundY(x, z, hint), physics = this.app.physics;
    // Lincoln's east approach and stairs sit above terrain. Bound the query to the
    // walks in landmarks/lincoln.mjs so the crowd can't climb the side buttresses.
    const depth = x + 1295.5, side = abs(z - 23.3), stairs = depth < 36;
    if (!physics || depth < 17 || depth > 85.42 || side > (stairs ? 10 : depth > 81 ? 15.6 : 20.5)) return ground;
    // Probe from above the landing even on spawn or when collision data arrives late.
    const top = 10.34 + (stairs ? 6.6 : .6) + .1;
    if (ground >= top) return ground;
    // Approach terraces and treads are level across their width. Sample the
    // center walk at the same depth to avoid hedge tops and granite caps.
    const y = physics.meshY(x, stairs ? z : 23.3, top, ground);
    return y > ground && physics.ny > .7 ? y : ground;
  },
  update(dt, app) {
    if (!this.S || !this.shown) return; const T0 = performance.now(), S = this.S, C = this.crowd, cam = app.camera, cp = cam.position, T = app.byName.traffic, hr = this.hours(); this.tick++; S.mix = hr; if (this.lastH === undefined || abs(app.sky.hour - this.lastH) > .3) { this.lastH = app.sky.hour; S.mixDirty = true; }
    const y0 = app.terrainY(cp.x, cp.z), high = max(0, cp.y - y0), p = app.player, x = cp.x + sin(this.fy || 0) * 25, z = cp.z + cos(this.fy || 0) * 25; { const e = cam.matrixWorld.elements; this.fy = atan2(-e[8], -e[10]); } S.radius = 150 + min(60, high * .5); S.target = this.cap * min(1.3, app.quality.crowd || 1) * (high > 320 ? 0 : 1); S.density = .105;
    if (hypot(x - this.cx, z - this.cz) > 170) this.settle(x, z); this.cx = x; this.cz = z; S.player = p?.pos && !app.fixedCam && p.mode !== 'fly' ? { x: p.pos.x, z: p.pos.z, r: p.mode === 'car' ? 2 : 1.1 } : null;
    S.step(dt, G.uTime.value); if (this.tick % 6 === 0) S.populate(x, z, (a, b, c) => T?.fr ? T.visible(a, app.terrainY(a, c) + 1, c) : true, false);
    const boot = app.booting; for (const q of S.P) { if (!q.on) { if (!q.off_) { C.hide(q.i); q.off_ = true; } continue; } if (q.fresh) { q.fresh = false; q.off_ = false; q.jog = q.jog || (!q.follow && q.mode === MODE.walk && q.seed > .955 && this.W.kind[q.e] === 2); if (q.jog) q.sp = 2.7 + q.seed; this.dress(q); q.y = NaN; }
      { const ax = q.x - cp.x, az = q.z - cp.z, a2 = ax * ax + az * az; if (a2 > 23000 || (a2 > 500 && T?.fr && !T.visible(q.x, (q.y === q.y ? q.y : cp.y - 1.6) + .9, q.z))) { if (q.mode !== MODE.sit) { q.phase += (q.dist || 0) / ((STRIDE[q.gait] || STRIDE.walk) * q.k); q.lost = true; } C.hide(q.i); continue; } if (q.lost) { q.lost = false; q.y = NaN; } }
      if (q.mode === MODE.sit) { const s = q.seat, sy = sin(s[3]), cy = cos(s[3]); if (q.y !== q.y || boot) { q.y = s[2]; const gy = app.groundY(s[0], s[1], s[2] + .4); if (abs(gy - s[2]) < .6) q.y = gy; } C.set(q.i, s[0] + cy * s[4] + sy * .02, q.y, s[1] - sy * s[4] + cy * .02, PI - s[3], CLIPS[q.clip], q.seed + q.idle / PERIOD[CLIPS[q.clip]]); continue; }
      const dx = q.x - cp.x, dz = q.z - cp.z, d2 = dx * dx + dz * dz; q.far = d2 > 3600; if (q.y !== q.y || d2 < 1600 || (this.tick + q.i) % 5 === 0 || boot) { q.gy = this.footY(q.x, q.z, q.y === q.y ? q.y + .3 : undefined); if (q.y !== q.y || boot || abs(q.gy - q.y) > 2) q.y = q.gy; } q.y += (q.gy - q.y) * min(1, dt * 13);
      const run = q.jog && q.v > 2, gt = run ? 'run' : q.gait || 'walk'; q.phase += (q.dist || 0) / (STRIDE[gt] * q.k); const still = 1 - min(1, q.v / .55), ic = this.still(q), I = CLIPS[ic]; if (still > .98) C.set(q.i, q.x, q.y, q.z, PI - q.yaw, I, q.seed + q.idle / PERIOD[I]); else C.set(q.i, q.x, q.y, q.z, PI - q.yaw, CLIPS[gt], q.phase, I, still); }
    // cyclists and scooter riders come from the traffic module
    const R = app.traffic.riders || []; for (let i = 0; i < RID; i++) { const r = R[i], s = this.cap + i; if (!r) { if (this.rid[i] !== -1) { C.hide(s); this.rid[i] = -1; } continue; } if (this.rid[i] !== r.id) { this.rid[i] = r.id; const h = rng(r.id * 7919 + 13); C.look(s, randomLook(h, { place: h() < .3 ? 'jogger' : 'street', season: Math.round(G.uSeason.value) })); } C.set(s, r.x, r.y, r.z, r.yaw, r.bike ? CLIPS.cycle : CLIPS.idle, r.bike ? r.crank : .2 + r.seed); }
    C.commit(cam); this.cost += (performance.now() - T0 - this.cost) * .03; } };
