// 「流霞」的武器：追踪光针「霞针」、浮游棱镜「浮光」、折射光束「折光」、光雨「霞雨」、引力井「归墟」、大招「万霞」。紫与粉。
import * as THREE from 'three';
import { Beam } from '../fx/light.js';
import { Swarm, prismGeo, prismMat, Well, Marker } from '../fx/magic.js';
import { LIU } from '../mech/liu.js';
import { clamp, damp, lerp, smooth, rand, easeOut, easeIn, TAU } from '../util.js';
import { Kit, V3, UP, Z } from './kit.js';

const ACT = LIU.act, _a = V3(), _b = V3(), _c = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const VIO = [0.72, 0.42, 1], HOT = [7.5, 2.6, 11], TINT = [6.2, 2.4, 9.5], ND = 12, NR = 48;
// 折射后的七道光，各有自己的颜色 [主色, 边缘, 核心]
const SPEC = [[[6.4, 0.9, 1.6], [3.4, 0.4, 2.4], [7, 3, 3.6]], [[6.4, 1.2, 3.6], [3.4, 0.5, 4], [7, 3.2, 5]], [[5, 1.1, 6.4], [3, 0.6, 5.6], [6, 3.4, 7]], [[3, 1.4, 7.2], [2.2, 0.7, 6], [4.6, 3.8, 7.4]], [[1.5, 2.2, 7], [1.6, 0.9, 5.6], [3.4, 4.4, 7.4]], [[1, 3.8, 5.8], [1.2, 1.4, 5], [3, 5.4, 6.8]], [[5.6, 3, 1], [4, 1, 2.6], [7, 5, 3]]];

export class LiuKit extends Kit {
  constructor(C) {
    super(C); const { scene, fxScene } = this.g; this.cool = { wave: 0.9, cannon: 1.6, meteor: 6 }; this.shots = []; this.rays = []; this.rain = null; this.orb = null; this.bi = 0; this.bt = 0;
    this.names = [['bolt', '霞针', '左键'], ['missile', '浮光', '右键'], ['wave', '折光', 'Q'], ['cannon', '霞雨', 'E'], ['meteor', '归墟', 'G'], ['ult', '万霞', 'F']];
    this.help = [['左键', '光针三连发，会拐弯追踪'], ['右键 / R', '按住锁定，松开放出浮游棱镜', '棱镜飞到目标身边逐个射击'], ['Q', '「折光」：光束经棱镜散成七道', '蓄得越满持续越久'], ['E', '按住划定范围，松开降下「霞雨」'], ['G', '引力井「归墟」：先吸进去，再炸开'], ['F', '大招「万霞」：天上的光环向内收拢']];
    this.prisms = new Swarm(scene, prismGeo(), prismMat(), ND + NR + 2, true); this.D = Array.from({ length: ND }, (_, i) => ({ i, p: V3(), q: new THREE.Quaternion(), st: 'orbit', L: [], t: 0, tr: null, goal: V3(), s: 0 })); this.beams = Array.from({ length: 12 }, (_, i) => new Beam(fxScene, ...SPEC[i % 7])); this.well = new Well(fxScene); this.mark = new Marker(fxScene, [2.2, 0.9, 3.2]); this.idle = 0;
  }
  get nd() { return this.up.missile ? ND : 8; }
  get busy() { return this.D.some((d) => d.st !== 'orbit') || !!this.rain || !!this.orb; }
  show(on) { const q = this.p.center(V3()); this.beams.forEach((b) => (on ? b.set(q, Z, 10, 1, 0.01) : b.hide())); this.prisms.begin(); if (on) { this.prisms.put(q, _q, 1); this.well.set(q, 1, 0.01); this.mark.set(q, 1, 0.01); } else { this.well.hide(); this.mark.hide(); } this.prisms.flush(); }
  update(dt, on) { this.prisms.begin(); this.upShots(dt); this.upDrones(dt, on); this.upRays(dt); this.upRain(dt); this.upOrb(dt); if (this.crystal) this.prisms.put(this.crystal.p, this.crystal.q, this.crystal.s); if (this.act?.kit === this) this.halo(this.act); this.prisms.flush(); }

  // ================= 霞针 =================
  startBolt() { this.begin('bolt', this.bolt, { soft: true, move: 1, boost: true, leanK: 1, pose: ACT.rifle, stiff: 240, zeta: 0.8, rifle: true, w: 0, idle: 0, yaw: this.rig.yaw }); this.bt = 0.05; this.st.move('bolt'); }
  bolt(A, dt, inp) {
    A.yaw = this.rig.yaw; this.p.aimDir.subVectors(this.aim, this.p.boneWorld('rifle', 0, 0, 0, _a)).normalize();
    if (inp?.held('M0')) { A.w = Math.min(1, A.w + dt * 12); A.idle = 0; this.bt -= dt; while (this.bt <= 0) { this.bt += 0.15; this.shoot(); } } else { A.idle += dt; A.w = 1 - smooth(0.12, 0.4, A.idle); if (A.idle > 0.4) this.end(); }
  }
  shoot() {
    const i = this.bi++, d = V3().subVectors(this.aim, this.p.center(_a)).normalize(), r = V3(d.z, 0, -d.x).normalize(), u = V3().crossVectors(d, r); if (i % 7 === 6) this.st.move('bolt');
    const N = this.up.bolt ? 5 : 3; for (let k = 0; k < N; k++) { const a = i * 0.9 + k / N * TAU, o = k ? this.p.boneWorld(k % 2 ? 'padL' : 'padR', 0, 0.6, 0.6, V3()) : this.p.boneWorld('rifle', 0, 0.05, 3, V3()), v = d.clone().addScaledVector(r, Math.cos(a) * rand(0.35, 0.7)).addScaledVector(u, -Math.abs(Math.sin(a)) * rand(0.25, 0.6)).normalize(); this.shots.push({ p: o, v, to: this.aimT ? { t: this.aimT, o: this.C.aimO.clone() } : { q: this.aim.clone().add(_b.set(rand(-6, 6), rand(-5, 5), rand(-6, 6))) }, t: 0, sp: 380, k }); this.fx.sparks.glow(o, k ? 2.6 : 4.4, [3.4, 1.2, 5.2], 0.07); }
    this.p.lit = 0.8; this.fx.light(this.p.boneWorld('rifle', 0, 0, 3, _a), VIO, 4, 0.09, 60); this.p.poser.kick('shR', 70, 0, 0); this.au.play('needle', null, rand(0.94, 1.08)); this.rig.shake(0.03); this.rig.kick += 0.16;
  }
  upShots(dt) {
    const L = this.shots; for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i]; s.t += dt; s.sp = Math.min(1100, s.sp + 1700 * dt); const D = _b.subVectors(this.lockPos(s.to, _a), s.p).length(); _b.multiplyScalar(1 / (D || 1)); if (!s.pass) { s.v.lerp(_b, 1 - Math.exp(-(1.2 + s.t * 26) * dt)).normalize(); if (D < 14) s.pass = true; }
      const step = s.sp * dt, n = Math.max(1, Math.ceil(step / 6)); let hit = false; for (let k = 0; k < n && !hit; k++) { s.p.addScaledVector(s.v, step / n); hit = this.blocked(s.p); }
      if (hit) { L.splice(i, 1); this.fx.explosion(s.p, 15, { tint: TINT, lc: VIO, fire: 0.04 }); this.fx.burst(s.p, 7, 100, HOT, null, 1, 0.09, 0.45); this.hit(s.p, 8, 'bolt', { tr: 11, force: 80 }); continue; }
      if (s.t > 3) { L.splice(i, 1); continue; } this.fx.bolts.put(s.p, s.v, Math.min(38, s.t * 420 + 2), 0.85, s.k === 0 ? [11, 3, 6.5] : s.k === 1 ? [6, 2.6, 12] : [8.5, 2.4, 10]);
    }
  }

  // ================= 浮光：浮游棱镜 =================
  release(L) {
    while (L.length < (this.up.missile ? 30 : 16)) L.push(this.pickLock() || { q: this.aim.clone().add(_a.set(rand(-34, 34), rand(-8, 24), rand(-34, 34))) }); this.g.caption('浮光', 'FLOATING PRISMS'); this.st.move('missile'); this.au.play('bits'); this.p.lit = 1; this.rig.shake(0.25); L.forEach((l, i) => { const d = this.D[i % this.nd]; d.L.push(l); if (d.st !== 'out') { d.st = 'out'; d.cur = null; d.t = -(i % this.nd) * 0.035; } });
    if (!this.act || this.act.soft) this.swap(() => this.begin('salvo', (A) => { if (A.t > 0.6) A.w = 1 - (A.t - 0.6) / 0.25; if (A.t > 0.85) this.end(); }, { soft: true, wings: true, pose: ACT.missile, move: 0.8, boost: true, stiff: 260, w: 1, leanK: 0.7 }));
  }
  upDrones(dt, on) {
    const p = this.p, c = p.center(_c).clone(), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); this.idle += dt; const any = on || this.D.some((d) => d.st !== 'orbit'); if (!any) return; const vis = on && !p.wingHide;
    for (const d of this.D) {
      d.t += dt; if (d.st === 'orbit') { // 在背后围成一圈缓缓转动，极速时收拢成拖尾
        const a = this.idle * 0.5 + d.i / this.nd * TAU, bk = p.boostK, R = lerp(7.2, 4.6, bk), x = Math.cos(a) * R, y = Math.sin(a) * R + 3.2, z = -4.5 - bk * (6 + d.i * 1.6); d.goal.set(c.x + cy * x + sy * z, c.y + y + Math.sin(this.idle * 1.7 + d.i) * 0.5, c.z - sy * x + cy * z); if (d.p.distanceTo(d.goal) > 260) d.p.copy(d.goal); d.p.addScaledVector(p.vel, dt); d.p.lerp(d.goal, 1 - Math.exp(-14 * dt)); _a.set(cy * Math.cos(a), Math.sin(a), -sy * Math.cos(a)); if (bk > 0.4) _a.set(sy, 0, cy); d.q.slerp(_q.setFromUnitVectors(Z, _a.normalize()), 1 - Math.exp(-10 * dt)); d.s = damp(d.s, vis && !this.hideD && d.i < this.nd ? 0.5 : 0, 9, dt); if (d.tr) { this.fx.trails.end(d.tr); d.tr = null; }
      } else if (d.st === 'out') {
        if (d.t < 0) continue; if (!d.cur) { d.cur = d.L.shift(); if (!d.cur) { d.st = 'orbit'; if (d.tr) { this.fx.trails.end(d.tr); d.tr = null; } continue; } const g = this.lockPos(d.cur, _a); if (d.cur.t && !d.cur.t.on) d.cur = { q: g.clone() }; d.off = V3(rand(-1, 1), rand(0.15, 0.9), rand(-1, 1)).normalize().multiplyScalar(rand(46, 90)); d.off.addScaledVector(_b.subVectors(c, g).normalize(), 34); d.t = 0; d.tr ??= this.fx.trails.create({ width: 0.7, color: [1.7, 0.6, 2.8], life: 0.32, minDist: 4 }); }
        const g = this.lockPos(d.cur, _a); d.p.lerp(_b.copy(g).add(d.off), 1 - Math.exp(-15 * dt)); _b.subVectors(g, d.p).normalize(); d.q.slerp(_q.setFromUnitVectors(Z, _b), 1 - Math.exp(-22 * dt)); d.s = damp(d.s, 2.1, 10, dt); if (d.tr) this.fx.trails.push(d.tr, d.p.x, d.p.y, d.p.z); if (d.t > 0.12) this.fx.sparks.glow(_c.copy(d.p).addScaledVector(_b, 5), 3 + d.t * 16, [3, 1, 4.6], 0.04);
        if (d.t > 0.21) { const e = g.clone(); this.rays.push({ a: d.p.clone(), b: e, t: 0 }); this.fx.explosion(e, rand(20, 30), { tint: TINT, lc: VIO }); this.hit(e, rand(13, 17), 'missile', { force: 100, tr: 20 }); this.fx.sparks.star(d.p, 14, [3.6, 1.6, 5.4], 0.12); this.au.play('ray', d.p, rand(0.9, 1.15)); this.rig.shakeAt(e, 0.2); d.cur = null; d.p.addScaledVector(_b, -5); }
      }
      if (d.s > 0.02) this.prisms.put(d.p, d.q, d.s);
    }
  }
  upRays(dt) { for (let i = this.rays.length - 1; i >= 0; i--) { const r = this.rays[i]; r.t += dt; const k = 1 - r.t / 0.16; if (k <= 0) { this.rays.splice(i, 1); continue; } _a.subVectors(r.b, r.a); const l = _a.length(); this.fx.bolts.put(r.b, _a.multiplyScalar(1 / (l || 1)), l, 1.5 * k + 0.2, [9, 3.2, 13], k); } }

  // ================= 折光 =================
  startQ() { this.ch = 0; this.begin('wave', this.wave, { wings: true, st: 'charge', s: 0, pose: ACT.waveA, move: 0.6, boost: true, stiff: 260, zeta: 0.8, leanK: 0.5, w: 1, yaw: this.rig.yaw, hot: 0 }).stop = () => { this.beams.forEach((b) => b.hide()); this.crystal = null; }; this.chSnd = this.au.loop('charge'); }
  wave(A, dt, inp) {
    A.s += dt; A.yaw = this.rig.yaw; const p = this.p, o = p.boneWorld('rifle', 0, 0.05, 3, V3());
    if (A.st === 'charge') {
      this.ch = Math.min(1, this.ch + dt / 0.85); const k = this.ch; A.hot = k; this.chSnd?.set(k * 0.8); p.camPull = k * 8; this.rig.shake(dt * k * 0.6); const q = p.center(V3()).addScaledVector(this.rig.dir, 11); this.crystal = { p: q, q: new THREE.Quaternion().setFromAxisAngle(UP, A.s * 5), s: 0.6 + k * 1.6 }; this.gather(q, 10, 26, 2 + k * 4, HOT, 0.24); this.fx.sparks.glow(q, 4 + k * 9, [1.4, 0.5, 2.2], 0.05); if (k >= 1 && !A.full) { A.full = true; this.au.play('ready'); this.fx.sparks.star(q, 40, [2.6, 1.2, 3.8], 0.26); }
      if ((!inp || !inp.held('KeyQ')) && A.s > 0.16) { this.C.cast('wave', k); A.st = 'fire'; A.s = 0; A.k = k; A.dur = (0.55 + k * 1.35) * (this.up.wave ? 1.5 : 1); A.pose = ACT.rifle; A.stiff = 420; A.hot = 0.5; A.rifle = true; A.tick = 0; A.n = 0; A.trail = []; A.move = 0.5; A.dir = this.rig.dir.clone(); this.chSnd?.stop(); this.chSnd = null; this.st.move('wave'); this.g.caption('折光', 'REFRACTION'); this.au.play(k > 0.6 ? 'beamBig' : 'beam', null, 1, A.dur); this.rig.fovKick += 10 + k * 8; this.rig.kick += 8; this.rig.shake(0.45); this.g.flash([0.95, 0.86, 1], 0.3 * k, 0.14); }
    } else if (A.st === 'fire') {
      const t = A.s / A.dur, on = smooth(0, 0.06, t) * (1 - smooth(0.86, 1, t)); p.aimDir.copy(A.dir); A.dir.lerp(_a.subVectors(this.aim, o).normalize(), 1 - Math.exp(-(this.trk ? 12 : 5) * dt)).normalize(); const D = clamp(this.aimDist * 0.5, this.trk ? 50 : 90, 340), X = V3().copy(o).addScaledVector(A.dir, D), r = (1.5 + A.k * 1.7) * (this.up.wave ? 1.4 : 1), w = V3(A.dir.z, 0, -A.dir.x).normalize(), u = V3().crossVectors(A.dir, w); this.beams[7].tint([5.2, 1.6, 6.6], [3.2, 0.7, 5.4], [6.4, 3.6, 7.4]); this.beams[7].set(o, A.dir, D, r * 1.2 * (0.3 + 0.7 * on), on); p.camSide = 14; p.camUp = 5; p.camPull = 12;
      this.crystal = { p: X, q: new THREE.Quaternion().setFromUnitVectors(Z, UP).multiply(_q.setFromAxisAngle(Z, A.s * 7)), s: 7.5 * easeOut(clamp(A.s / 0.12, 0, 1)) * (0.2 + 0.8 * on) }; this.fx.sparks.glow(X, 30 * on, [1.5, 0.7, 2.2], 0.05); this.fx.light(X, VIO, 26 * on, 0.1, 300); this.fx.warp.heat(X, 26, 0.02 * on); this.rig.shake(dt * 1.7);
      // 七道分光左右张开，再缓缓扫动
      const op = easeOut(clamp(A.s / 0.4, 0, 1), 2); A.dirs = SPEC.map((_, i) => { const cl = this.trk ? 1 - 0.94 * smooth(0.12, 0.42, t) : 1, a = ((i - 3) / 3 * 0.62 * op + Math.sin(A.s * 2.4) * 0.10) * cl, e = (-0.10 * op + Math.sin(A.s * 3.1 + i * 1.7) * 0.06 * op) * cl; return V3().copy(A.dir).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(u, e).normalize(); }); A.dirs.forEach((d, i) => { const len = d.y < -0.004 ? Math.min(1500, X.y / -d.y) : 1500; this.beams[i].set(X, d, len, r * (0.3 + 0.7 * on), on * 0.9); });
      if ((A.tick -= dt) <= 0) { A.tick = 0.045; for (let k = 0; k < 2; k++) { const i = A.n++ % 7, d = A.dirs[i], len = d.y < -0.004 ? Math.min(1100, X.y / -d.y) : 1100; this.beamHit(A, X, d, len, r + 0.6, 'wave', 15 + A.k * 8); } }
      if (t >= 1) { A.st = 'cool'; A.s = 0; A.hot = 0; A.rifle = false; this.beams.forEach((b) => b.hide()); this.fx.burst(X, 60, 160, HOT, null, 1, 0.16, 1); this.fx.shells.spawn(X, 6, 60, 0.4, [2.6, 1.2, 4.2]); this.crystal = null; this.aftermath(A.trail, 'wave'); this.au.play('shatter'); }
    } else { p.camSide = undefined; p.camUp = 0; p.camPull = 0; A.w = 1 - smooth(0.0, 0.3, A.s); if (A.s > 0.3) this.end(); }
  }

  // ================= 霞雨 =================
  startE() { this.ch = 0; this.begin('cannon', this.cannon, { wings: true, st: 'charge', s: 0, pose: ACT.ultA, move: 0.7, stiff: 200, zeta: 0.8, leanK: 0.4, w: 1 }).stop = () => { if (!this.rain) this.mark.hide(); }; this.chSnd = this.au.loop('charge'); this.st.move('cannon'); }
  cannon(A, dt, inp) {
    const p = this.p; A.s += dt; A.yaw = this.rig.yaw;
    if (A.st === 'charge') {
      this.ch = Math.min(1, this.ch + dt / 1.3); const k = this.ch; A.hot = k * 0.7; this.chSnd?.set(k); p.camPull = 14 * k; p.camUp = 10 * k; A.e = this.ground(1300, A.e || V3()); this.mark.set(A.e, 55 + k * 120, 0.7 + 0.3 * Math.sin(A.s * 12), k); for (let i = 0; i < 3; i++) { const a = rand(TAU), r = 55 + k * 120; this.fx.sparks.add(A.e.x + Math.cos(a) * r, 2, A.e.z + Math.sin(a) * r, 0, rand(60, 160), 0, rand(0.5, 1), rand(0.2, 0.4), 0.09, 0.3, 0, ...HOT); }
      if (k >= 1 && !A.full) { A.full = true; this.au.play('ready'); this.fx.sparks.star(p.center(_a), 50, [2.8, 1.2, 4], 0.3); }
      if ((!inp || !inp.held('KeyE')) && A.s > 0.26) { A.st = 'cool'; A.s = 0; A.pose = ACT.waveB; A.stiff = 420; A.hot = 0; this.chSnd?.stop(); this.chSnd = null; this.C.cast('cannon', k); this.rain = { e: A.e.clone(), R: (55 + k * 120) * (this.up.cannon ? 1.3 : 1), N: Math.round((28 + k * 92) * (this.up.cannon ? 1.5 : 1)), n: 0, t: 0, T: 1.0 + k * 1.7, L: [] }; this.g.caption('霞雨', 'RAIN OF LIGHT'); this.au.play('rain', null, 1, 1.2 + k * 1.8); this.rig.fovKick += 8; this.rig.shake(0.3); }
    } else { p.camPull = damp(p.camPull, 0, 4, dt); p.camUp = damp(p.camUp, 0, 4, dt); A.w = 1 - smooth(0.2, 0.5, A.s); if (A.s > 0.5) this.end(); }
  }
  upRain(dt) {
    const Q = this.rain; if (!Q) { if (!(this.act?.name === 'cannon' && this.act.st === 'charge' && this.C.kit === this)) this.mark.hide(); return; } Q.t += dt; const TK = this.trk; if (TK) { const dx = TK.p.x - Q.e.x, dz = TK.p.z - Q.e.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, 95 * dt); Q.e.x += dx / d * v; Q.e.z += dz / d * v; } this.mark.set(Q.e, Q.R, 0.8 * (1 - smooth(Q.T, Q.T + 0.6, Q.t)), 1); if (Q.t < Q.T) this.fx.light({ x: Q.e.x, y: 90, z: Q.e.z }, VIO, 24, 0.12, Q.R * 3.4);
    while (Q.n < Q.N && Q.n / Q.N * Q.T <= Q.t) { Q.n++; const a = rand(TAU), r = Math.sqrt(Math.random()) * Q.R; let x = Q.e.x + Math.cos(a) * r, z = Q.e.z + Math.sin(a) * r, y = 0; for (let h = 270; h > 2; h -= 5) if (this.city.hit(x, h, z) >= 0) { y = h; break; } const fo = this.C.ultFoe()?.own; if (fo && Math.random() < 0.45) { const q = fo.parts[(Math.random() * fo.parts.length) | 0]; if (q.on && Math.hypot(q.p.x - Q.e.x, q.p.z - Q.e.z) < Q.R) { x = q.p.x + rand(-6, 6); z = q.p.z + rand(-6, 6); y = Math.max(y, q.p.y); } } Q.L.push({ x, z, y, h: y + 1100, big: Math.random() < 0.18, c: SPEC[(Math.random() * 7) | 0][0] }); if (Q.n % 3 === 0) this.au.play('lance', { x, y, z }, rand(0.85, 1.2)); }
    for (let i = Q.L.length - 1; i >= 0; i--) { const s = Q.L[i]; s.h -= 1900 * dt; if (s.h <= s.y) { Q.L.splice(i, 1); const p = V3(s.x, Math.max(3, s.y), s.z), S = s.big ? rand(38, 50) : rand(20, 30); this.fx.explosion(p, S, { tint: TINT, lc: VIO, fire: 0.1 }); this.hit(p, s.big ? 25 : 15, 'cannon', { dmg: 3, force: 100, tr: 26 }); this.fx.burst(p, 9, 130, s.c.map((v) => v * 1.7), UP, 0.8, 0.14, 0.7); this.rig.shakeAt(p, 0.24); if (s.big) this.fx.shells.spawn(p, 5, 44, 0.4, [2.4, 1, 3.8]); continue; } this.fx.bolts.put(_a.set(s.x, s.h, s.z), _b.set(0, -1, 0), s.big ? 210 : 130, s.big ? 3 : 1.5, s.c.map((v) => v * 1.8)); }
    if (Q.t > Q.T + 1.2 && !Q.L.length) { this.rain = null; this.mark.hide(); }
  }

  // ================= 归墟：引力井 =================
  startG() { this.st.move('meteor'); this.C.cast('meteor'); this.begin('meteor', (A, dt) => { A.s += dt; A.yaw = this.rig.yaw; const o = this.p.boneWorld('rifle', 0, 0.05, 3, V3()); this.p.aimDir.subVectors(this.aim, o).normalize(); if (!A.go) { this.fx.sparks.glow(o, 3 + A.s * 18, [1.4, 0.4, 2.4], 0.05); this.gather(o, 8, 20, 4, HOT, 0.2); if (A.s > 0.3) { A.go = true; this.orb = { p: o.clone(), d: this.p.aimDir.clone(), t: 0, st: 0, tick: 0, D: this.aimDist }; this.au.play('shell'); this.rig.kick += 10; this.rig.shake(0.4); this.g.caption('归墟', 'EVENT HORIZON'); this.p.vel.addScaledVector(this.p.aimDir, -40); } } A.w = 1 - smooth(0.55, 0.85, A.s); if (A.s > 0.85) this.end(); }, { wings: true, st: 'wind', s: 0, pose: ACT.rifle, rifle: true, move: 0.6, stiff: 320, zeta: 0.8, leanK: 0.3, w: 1 }); }
  upOrb(dt) {
    const o = this.orb; if (!o) return; o.t += dt; const fx = this.fx;
    if (o.st === 0) { const st = 620 * dt, n = Math.ceil(st / 6); let hit = o.t > 2.4; if (this.trk) this.steer(o.p, o.d, this.trk.p, 3.2, dt); for (let k = 0; k < n && !hit; k++) { o.p.addScaledVector(o.d, st / n); hit = this.blocked(o.p, 8) || o.p.y < 6; } this.well.set(o.p, 5.5 + o.p.distanceTo(this.p.pos) * 0.008 + Math.sin(o.t * 30) * 0.4, 1); fx.sparks.glow(o.p, 22, [1.2, 0.35, 1.9], 0.05); fx.warp.heat(o.p, 20, 0.02); for (let i = 0; i < 3; i++) fx.sparks.add(o.p.x + rand(-4, 4), o.p.y + rand(-4, 4), o.p.z + rand(-4, 4), rand(-9, 9), rand(-9, 9), rand(-9, 9), 0.6, 0.18, 0.05, 1, 0, ...HOT); if (hit) { o.st = 1; o.t = 0; o.p.y = Math.max(46, o.p.y + 14); this.au.play('well'); this.rig.shake(0.5); fx.warp.shock(o.p, 240, 10, 0.7, 0.05, 0.3); } return; }
    if (this.trk) { const q = this.trk.p, d = q.distanceTo(o.p); if (d > 4) o.p.lerp(q, Math.min(1, 55 * dt / d)); o.p.y = Math.max(40, o.p.y); }
    const far = 1 + clamp((o.p.distanceTo(this.p.pos) - 250) / 900, 0, 1) * 0.9, U = this.up.meteor ? 1.35 : 1, T = this.up.meteor ? 2.7 : 2.0, k = clamp(o.t / T, 0, 1), R = far * lerp(7, 25, easeOut(k, 2)) * (1 - smooth(0.90, 1, k) * 0.9) + Math.sin(o.t * 40) * 0.3, reach = (34 + 62 * k) * U; this.well.set(o.p, R, 1); fx.warp.heat(o.p, R * 4.5, 0.05); fx.light(o.p, VIO, 34, 0.1, 420); this.rig.shakeAt(o.p, 0.05 + k * 0.12);
    for (let i = 0; i < 9; i++) { const a = rand(TAU), e = Math.asin(rand(-0.5, 0.8)), r = rand(50, 170), c = Math.cos(e), x = Math.cos(a) * c, y = Math.sin(e), z = Math.sin(a) * c, l = rand(0.35, 0.7), sw = 0.7; fx.sparks.add(o.p.x + x * r, Math.max(1, o.p.y + y * r), o.p.z + z * r, (-x - z * sw) * r / l, -y * r / l, (-z + x * sw) * r / l, l, rand(0.14, 0.34), 0.05, 0.6, 0, ...HOT); }
    for (let i = 0; i < 2; i++) { const a = rand(TAU), r = reach * rand(0.9, 1.5), l = rand(0.7, 1.2); fx.smoke.add(o.p.x + Math.cos(a) * r, rand(4, 40), o.p.z + Math.sin(a) * r, (-Math.cos(a) - Math.sin(a) * 0.7) * r / l, (o.p.y - 20) / l, (-Math.sin(a) + Math.cos(a) * 0.7) * r / l, { life: l, s0: rand(9, 15), s1: 5, a: 0.6, c: [0.40, 0.34, 0.36], k: 1, drag: 0.3, rise: 0 }); }
    if ((o.tick -= dt) < 0) { o.tick = 0.11; const n = this.city.damageSphere(o.p, reach, { force: -85, heat: false }), g = this.city.damageSphere(_a.set(o.p.x, 6, o.p.z), reach * 0.62, { force: -60, heat: false }); if (n + g) { this.g.gain('meteor', (n + g) * 0.6); this.au.play('crumble', o.p); } fx.dmg?.stamp(o.p.x, o.p.z, reach * 1.2, 0.3, 0.7, 0.6, 0); if (((o.pulse = (o.pulse || 0) + 1) % 3) === 0) fx.warp.shock(o.p, 190, R, 0.45, 0.03, 0.3); this.tg.blast(o.p, reach, 1.5, 'meteor'); }
    if (k >= 1) { this.orb = null; this.well.hide(); this.detonate(o.p.clone(), 96 * U, 380 * U, 'meteor', { shell: [3.4, 1.2, 6] }); fx.shells.spawn(o.p, 10, 210, 0.8, [2.6, 0.9, 5]); fx.burst(o.p, 110, 300, HOT, null, 1, 0.24, 1.4); }
  }

  // ================= 大招「万霞」 =================
  startUlt() { const A = this.ultBegin(this.ult, '万霞', 'TEN THOUSAND HAZES', ACT.ultA); A.kit = this; A.stop = () => { this.beams.forEach((b) => b.hide()); this.hideD = false; }; }
  // 天上的棱镜环：四十八枚棱镜，朝下对准同一片街区
  ringAt(A, i, o) { const a = A.rot * 0.6 + i / NR * TAU; return o.set(A.E.x + Math.cos(a) * A.RR, A.H + Math.sin(a * 3 + A.t * 2) * 6, A.E.z + Math.sin(a) * A.RR); }
  halo(A) { if (!A.E || A.t > 7.4) return; const k = smooth(1.2, 2.5, A.t); for (let i = 0; i < NR; i++) { const s = clamp(k * 2.2 - i / NR * 1.2, 0, 1) * (1 - smooth(6.9, 7.3, A.t)); if (s < 0.02) continue; const q = this.ringAt(A, i, _a); this.prisms.put(q, _q.setFromUnitVectors(Z, _b.set(A.E.x - q.x, -A.H * 1.15, A.E.z - q.z).normalize()), s * 9); } }
  ult(A, dt) {
    const p = this.p, t = A.t, fx = this.fx, c = this.ultHold(A, dt), T1 = 1.3, T2 = 2.9, T3 = 3.25, T4 = 6.6, T5 = 9.4, f = A.dir; if (t < 0.9) { f.lerp(this.rig.dir, 1 - Math.exp(-5 * dt)).normalize(); A.yaw = Math.atan2(f.x, f.z); } const fh = V3(Math.sin(A.yaw), 0, Math.cos(A.yaw)), rt = V3(-fh.z, 0, fh.x); this.ultK = smooth(0, 0.6, t) * (1 - smooth(7, 8, t)); A.throttle = t < T4 ? 0.8 : 0; A.hot = smooth(0.2, 1, t) * (1 - smooth(T4, T4 + 0.5, t)); A.rot += dt * lerp(0.4, 1.7, smooth(T2, T4, t)); this.hideD = t < T5 - 0.6;
    if (!A.E && t > 0.9) { A.E = this.ultSpot(420, V3().addScaledVector(fh, 620)); A.RR = 235; A.H = 470; }
    if (t < T3 && Math.random() < 0.9) for (let i = 0; i < 3; i++) { const a = rand(TAU), r = rand(8, 80); fx.sparks.add(c.x + Math.cos(a) * r, c.y - rand(10, 40), c.z + Math.sin(a) * r, 0, rand(40, 120), 0, rand(0.5, 1.1), 0.1, 0.09, 0.2, 0, ...HOT); }
    if (t < T1) { this.closeup(c, fh, rt, t / T1, t, A, [5.4, 2.6, 8]); return; } const E = A.E, F0 = V3(E.x, 0, E.z);
    if (t < T2) { const k = (t - T1) / (T2 - T1); A.pose = ACT.ultB; A.stiff = 130; this.rig.cine = { snap: t - T1 < 0.05, pos: F0.clone().addScaledVector(fh, -330 + k * 40).addScaledVector(rt, 120).addScaledVector(UP, 150 + k * 20), look: F0.clone().addScaledVector(UP, 330 + k * 60), fov: lerp(76, 70, k), roll: 0.06 - k * 0.06 }; for (let i = 0; i < 4; i++) { const q = this.ringAt(A, (Math.random() * NR) | 0, V3()); fx.sparks.glow(q, 26, [1.6, 0.6, 2.6], 0.14); } fx.light({ x: E.x, y: A.H - 60, z: E.z }, VIO, 30 * k, 0.12, 700); this.rig.shake(dt * (0.5 + k)); if (!A.ringed) { A.ringed = true; this.au.play('bits'); } }
    else if (t < T3) { if (!A.hush) { A.hush = true; this.au.hush(T3 - T2 + 0.05); this.g.hush(T3 - T2); } this.rig.cine = { snap: t - T2 < 0.05, pos: F0.clone().addScaledVector(fh, -760).addScaledVector(rt, 260).addScaledVector(UP, 300), look: F0.clone().addScaledVector(UP, 270), fov: 58, roll: 0 }; }
    else if (t < T4) {
      const k = (t - T3) / (T4 - T3), on = smooth(0, 0.05, k) * (1 - smooth(0.94, 1, k)), R = lerp(330, 0, easeIn(k, 1.25)), w = 4 + 5 * k; if (!A.fired) { A.fired = true; this.au.play('ultBeam', null, 1, T4 - T3); this.g.flash([0.95, 0.88, 1], 0.8, 0.3); this.g.expose(0.5); this.g.hitstop(0.08); this.rig.shake(1); }
      A.pts = []; for (let i = 0; i < 12; i++) { const o = this.ringAt(A, i * 4, V3()), a = -A.rot * 1.3 + i / 12 * TAU, e = V3(E.x + Math.cos(a) * R, 0, E.z + Math.sin(a) * R), d = V3().subVectors(e, o), L = d.length(); d.multiplyScalar(1 / L); const S = SPEC[i % 7]; this.beams[i].tint(...S); this.beams[i].set(o, d, L + 4, w * (0.4 + 0.6 * on), on * 0.95); A.pts.push([o, d, L, e]); if (i % 3 === 0) fx.light(V3(e.x, 26, e.z), VIO, 22 * on, 0.12, 240); fx.sparks.glow(e, 34 * on, S[0].map((v) => v * 0.28), 0.05); }
      if ((A.tick -= dt) <= 0) { A.tick = 0.05; for (let q = 0; q < 4; q++) { const [o, d, L, e] = A.pts[(A.n = (A.n || 0) + 1) % 12], n = this.city.damageCapsule(_a.copy(o).addScaledVector(d, L * 0.45).clone(), e, w * 2 + 9, { force: 120 }); if (n) this.g.gain('ult', n * 0.8); this.city.isSea(e.x, e.z) ? fx.splash(e, 34) : (fx.explosion(V3(e.x, 6, e.z), rand(28, 46), { quiet: true, tint: TINT }), fx.dmg?.stamp(e.x, e.z, 26, 1, 0.4, 1, 1)); this.tg.line(o, d, L, w + 6, 6, 'ult'); } this.rig.shake(0.35); }
      const orb = k * 0.5; this.rig.cine = { snap: t - T3 < 0.05, pos: F0.clone().addScaledVector(fh, -760 * Math.cos(orb) + 40 * k).addScaledVector(rt, 260 + 520 * Math.sin(orb)).addScaledVector(UP, 300 + 60 * k), look: F0.clone().addScaledVector(UP, 210 - 60 * k), fov: 58, roll: 0.03 };
    } else {
      if (!A.final) { A.final = true; this.beams.forEach((b, i) => { if (i) b.hide(); }); A.f2 = 0; this.g.expose(0.6); this.detonate(V3(E.x, 14, E.z), 172, 720, 'ult', { shell: [3.8, 1.6, 6.4], nova: true }); fx.shells.spawn(E, 30, 300, 1.0, [2.8, 1.2, 5]); }
      A.f2 += dt; const k = 1 - smooth(0.35, 0.95, A.f2); this.beams[0].tint([5.2, 1.8, 7], [3.4, 0.8, 6], [7, 4.2, 8]); k > 0.01 ? this.beams[0].set(V3(E.x, 1400, E.z), V3(0, -1, 0), 1404, 30 * k, k) : this.beams[0].hide(); const q = t - T4; A.w = 1 - smooth(T4 + 0.6, T4 + 1.2, t); p.camPull = 50 * (1 - smooth(T5 - 1, T5, t)); if (t < T5 - 0.4) this.rig.cine = { snap: q < 0.05, pos: F0.clone().addScaledVector(fh, -880 - q * 40).addScaledVector(rt, 540 + q * 24).addScaledVector(UP, 420 + q * 14), look: F0.clone().addScaledVector(UP, 140 + q * 44), fov: 54, roll: 0.02 }; else if (this.rig.cine) { this.rig.cine = null; this.rig.cineW = 0; } if (t >= T5) this.ultEnd();
    }
  }
}
