// 战斗核心：瞄准、锁定、命中结算、光束破坏、大范围爆轰。具体招式在各机体的武器文件里（bai.js、liu.js、xuan.js）。
// 每个招式是一段小状态机（act），通过 player.action 接管机体姿态。
import * as THREE from 'three';
import { clamp, smooth, rand, pick } from '../util.js';
import { BaiKit } from './bai.js';
import { LiuKit } from './liu.js';
import { XuanKit } from './xuan.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V3(), _b = V3(), _c = V3(), _d = V3();

export class Combat {
  constructor(game) {
    Object.assign(this, { g: game, p: game.player, fx: game.fx, city: game.city, lm: game.landmarks, tg: game.targets, rig: game.rig, au: game.audio, st: game.style });
    this.act = null; this.locks = []; this.locking = false; this.lockT = 0; this.cd = { wave: 0, cannon: 0, meteor: 0 }; this.aim = V3(); this.aimT = null; this.aimDist = 600; this.ch = 0; this.ultK = 0; this.kits = [new XuanKit(this), new LiuKit(this), new BaiKit(this)];
  }
  get kit() { return this.kits[this.p.mi]; }
  begin(name, run, o) { this.act = { name, run, t: 0, ...o }; this.p.action = this.act; return this.act; }
  end() { this.act?.stop?.(); this.act = null; const p = this.p; p.action = null; p.camPull = p.camFov = p.camUp = 0; p.camSide = undefined; this.chSnd?.stop(); this.chSnd = null; }

  // 准星所指的世界坐标；准星附近有空中目标时自动吸附
  aimAt() {
    const r = this.rig, d = r.dir; _b.copy(r.pos).addScaledVector(d, r.dist * 0.9); let L = this.city.raycast(_b, d, 3200), best = null; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const k = _c.subVectors(t.p, _b).dot(d); if (k < 20 || k > L + t.r) continue; const off = _c.addScaledVector(d, -k).length(); if (off < t.r * 1.2 + k * 0.014) { best = t; L = k; } }
    this.aimT = best; this.aimDist = L; best ? this.aim.copy(best.p) : this.aim.copy(_b).addScaledVector(d, L); return this.aim;
  }
  // 球形命中：楼、塔、空中目标一起结算
  hit(p, r, kind, { dmg = 1, force = 70, tr = r } = {}) { const n = this.city.damageSphere(p, r, { force }), k = this.tg.blast(p, tr, dmg, kind), l = this.lm.hurt((x, y, z) => Math.hypot(x - p.x, y - p.y, z - p.z) - r, dmg * 0.5); if (n || k || l) this.g.gain(kind, n + k * 6 + l * 2); return n + k + l; }

  update(dt, inp) {
    if (this.p.sub) inp = null; this.aimAt(); for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); const A = this.act, K = this.kit, soft = !A || A.soft || (A.st === 'cool' && A.s > 0.12);
    if (inp && soft) {
      if (this.st.energy >= 100 && inp.take('KeyF', 0.6)) this.swap(() => K.startUlt()); else if (inp.held('KeyE') && this.cd.cannon <= 0) this.swap(() => K.startE()); else if (inp.held('KeyQ') && this.cd.wave <= 0) this.swap(() => K.startQ()); else if (this.cd.meteor <= 0 && inp.take('KeyG', 0.6)) this.swap(() => K.startG()); else if (inp.held('M0') && A?.name !== 'bolt') this.swap(() => K.startBolt());
    }
    if (this.act) { this.act.t += dt; this.act.run(this.act, dt, inp); }
    if (inp && !(this.act && ['ult', 'cannon'].includes(this.act.name))) this.lockOn(dt, inp); else if (this.locking) { this.locking = false; this.locks.length = 0; }
    this.fx.bolts.begin(); for (const k of this.kits) k.update(dt, k === K); this.fx.bolts.flush();
    const p = this.p; if (p.boosting) for (const t of this.tg.list) if (t.on && t.kind !== 'ship' && t.p.distanceTo(_a.set(p.pos.x, p.pos.y + 9, p.pos.z)) < t.r + 9) { this.tg.hurt(t, 9, 'smash'); this.rig.shake(0.25); }
  }
  swap(fn) { if (this.act) this.end(); fn(); }

  // ---- 锁定：三台机体共用，松开后由各自的武器结算 ----
  lockOn(dt, inp) {
    if (inp.held('M2') || inp.held('KeyR')) {
      if (!this.locking) { this.locking = true; this.locks.length = 0; this.lockT = 0; this.lockHeld = 0; this.au.play('lockStart'); } this.lockHeld += dt; this.lockT -= dt; let n = 0;
      while (this.lockT <= 0 && this.locks.length < 60 && n++ < 3) { this.lockT += Math.max(0.018, 0.07 - this.lockHeld * 0.03); const l = this.pickLock(); if (l) { this.locks.push(l); this.au.play('lock', null, 1 + this.locks.length * 0.010); } }
    } else if (this.locking) { this.locking = false; this.kit.release(this.locks.splice(0)); }
  }
  pickLock() {
    const o = this.rig.pos, f = this.rig.dir, cnt = new Map(); for (const l of this.locks) if (l.t) cnt.set(l.t, (cnt.get(l.t) || 0) + 1); let best = null, bs = 1e9; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const n = cnt.get(t) || 0; if (n >= t.cap) continue; const l = _b.subVectors(t.p, o).length(), k = _b.dot(f) / l; if (l > 1700 || k < 0.80) continue; const s = (1 - k) * 1200 + l * 0.12 + n * 60; if (s < bs) { bs = s; best = t; } }
    if (best && Math.random() < 0.7) return { t: best, o: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(best.r * 0.6) };
    for (let k = 0; k < 6; k++) { _b.copy(f); _b.x += rand(-0.36, 0.36); _b.y += rand(-0.24, 0.10); _b.z += rand(-0.36, 0.36); _b.normalize(); _c.copy(o).addScaledVector(_b, this.rig.dist); const d = this.city.raycast(_c, _b, 1500); if (d < 1490) { const q = _c.clone().addScaledVector(_b, d); if (!this.city.isSea(q.x, q.z)) return { q }; } } return best ? { t: best, o: V3() } : null;
  }
  beamHit(A, m, dir, len, r, kind, s) {
    const e = _d.copy(m).addScaledVector(dir, len).clone(), a = _c.copy(m).addScaledVector(dir, 14).clone(), hits = [], n = this.city.damageCapsule(a, e, r + 1.5, { force: 120, hits }), k = this.tg.line(m, dir, len, r, 2.4, kind), l = this.lm.hurt((x, y, z) => { const t = clamp(_a.set(x, y, z).sub(m).dot(dir), 0, len); return Math.hypot(x - m.x - dir.x * t, y - m.y - dir.y * t, z - m.z - dir.z * t) - r; }, 0.8); if (n || k || l) this.g.gain(kind, n * 0.8 + k * 8 + l);
    for (let i = 0; i < Math.min(3, hits.length); i++) this.fx.explosion(pick(hits), rand(0.7, 1.25) * s, { quiet: true }); for (const h of hits) if (A.trail.length < 90 && Math.random() < 0.4) A.trail.push(h); if (n) this.au.play('crumble', hits[0]);
    if (dir.y < 0 && len < 3390) { if (this.city.isSea(e.x, e.z)) this.fx.splash(e, s * 1.8); else { this.fx.dmg?.stamp(e.x, e.z, r * 2.6, 1, 0, 1, 1); this.fx.explosion(_a.copy(e).setY(2).clone(), s * 1.3, { quiet: true, fire: 0.3 }); A.trail.push(e.clone().setY(3)); } }
    for (let d = 0; d < Math.min(len, 1600); d += r * 3) { _a.copy(m).addScaledVector(dir, d); if (_a.y < 90) this.fx.dmg?.stamp(_a.x, _a.z, r * 5, _a.y < r * 2.6 ? 0.9 : 0, 1, 0, _a.y < r * 2.6 ? 1 : 0); if (_a.y < r * 2 && Math.random() < 0.2) this.fx.dust({ x: _a.x, y: 1, z: _a.z }, r * 1.8, 1); }
  }
  // 光束扫过的轨迹稍后依次殉爆
  aftermath(T, kind) { const o = this.p.pos; T.sort((a, b) => a.distanceToSquared(o) - b.distanceToSquared(o)); T.slice(0, 40).forEach((q, i) => this.fx.after(0.14 + i * 0.026, () => { this.fx.explosion(q, rand(24, 42)); if (i % 3 === 0) this.hit(q, 15, kind, { force: 90 }); })); }

  // 大范围爆轰：先抹掉爆心，再由近及远掏空周边楼基
  detonate(p, R, reach, kind, o = {}) {
    p.y = Math.max(3, p.y); const near = 1 - smooth(300, 1500, p.distanceTo(this.p.pos)); this.fx.bigBlast(p, R, o); this.g.flash([1, 0.93, 0.82], 0.35 + near * 0.45, 0.28); this.g.expose(0.35 + near * 0.35); this.g.hitstop(0.06); this.g.slowmo(0.7, 0.45); this.rig.fovKick += 10 + near * 10; this.hit(p, R * 0.74, kind, { dmg: 14, force: 150, tr: R * 1.7 });
    const N = 12, Rt = R * 0.74; for (let i = 1; i <= N; i++) this.fx.after(i * reach / N / 400, () => { const a = Rt + (reach - Rt) * (i - 1) / N, b = Rt + (reach - Rt) * i / N, k = 1 - i / (N + 1), C = this.city, O = C.o; this.fx.dmg?.stamp(p.x, p.z, b * 1.5, 0, 1); let n = 0, m = 0; for (const h of C.near(p.x, p.z, b, []).slice()) { const dx = O.x[h] - p.x, dz = O.z[h] - p.z, d = Math.hypot(dx, dz); if (d < a - 6 || d > b || Math.random() > k * 1.25 + 0.05 || m > 30) continue; m++; const t = Math.min(0.45, 14 / (d + 1)), q = V3(O.x[h] - dx * t, clamp(p.y * 0.3, 5, 26), O.z[h] - dz * t); n += C.damageSphere(q, 7 + 13 * k, { force: 70, heat: i < 4 }); if (m % 5 === 0) this.fx.dust(q, 13, 2); } if (n) this.g.gain(kind, n * 0.2); });
  }

}

