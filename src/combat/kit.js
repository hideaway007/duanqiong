// 武器组基类：把战斗核心的状态和结算方法转接过来，各机体的武器文件继承它。
import * as THREE from 'three';
import { clamp, rand, lerp, smooth } from '../util.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0), Z = V3(0, 0, 1);
const _a = V3(), _b = V3();
export class Kit {
  constructor(C) { this.C = C; for (const k of ['g', 'p', 'fx', 'city', 'lm', 'tg', 'rig', 'au', 'st', 'aim', 'cd', 'locks']) this[k] = C[k]; }
  get up() { return this.C.up; } get act() { return this.C.act; } get aimT() { return this.C.aimT; } get aimDist() { return this.C.aimDist; }
  get ch() { return this.C.ch; } set ch(v) { this.C.ch = v; } get chSnd() { return this.C.chSnd; } set chSnd(v) { this.C.chSnd = v; } get ultK() { return this.C.ultK; } set ultK(v) { this.C.ultK = v; }
  begin(n, run, o) { return this.C.begin(n, run.bind(this), o); } end() { this.C.end(); } swap(f) { this.C.swap(f); } pickLock() { return this.C.pickLock(); }
  hit(...a) { return this.C.hit(...a); } beamHit(...a) { return this.C.beamHit(...a); } detonate(...a) { return this.C.detonate(...a); } aftermath(...a) { return this.C.aftermath(...a); }
  get busy() { return false; } update() {} show() {}
  // 子弹沿途是否碰到楼、塔、空中目标或地面
  blocked(p, r = 3) { if (p.y < 0) return true; if (p.y < 640 && (this.city.hit(p.x, p.y, p.z) >= 0 || this.lm.inside(p.x, p.y, p.z))) return true; for (const t of this.tg.list) if (t.on && t.fall < 0 && t.p.distanceToSquared(p) < (t.r + r) ** 2) return true; return false; }
  lockPos(l, o) { return l.t ? o.copy(l.t.p).add(l.o) : o.copy(l.q); }
  get trk() { return this.C.trk; }
  // 把方向 d 朝目标 q 转过去，rate 是每秒最多转多少弧度；返回到目标的距离
  steer(p, d, q, rate, dt) { _a.subVectors(q, p); const D = _a.length(); if (D < 1) return D; _a.multiplyScalar(1 / D); const an = Math.acos(clamp(d.dot(_a), -1, 1)); if (an > 1e-3) { if (an > 3.1) _a.x += 0.02; d.lerp(_a, Math.min(1, rate * dt / an)).normalize(); } return D; }
  // 准星落在地面上的位置；对着天空时取前方固定距离
  ground(max = 1100, o = V3()) { o.copy(this.aim); const c = this.p.pos, dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1, D = o.y > 330 ? 620 : Math.min(d, max); return o.set(c.x + dx / d * D, 0, c.z + dz / d * D); }
  // 蓄力时粒子向一点汇聚
  gather(p, r0, r1, n, c, l = 0.26, w = 0.1) { for (let i = 0; i < n; i++) { _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const r = rand(r0, r1); this.fx.sparks.add(p.x + _b.x * r, p.y + _b.y * r, p.z + _b.z * r, -_b.x * r / l, -_b.y * r / l, -_b.z * r / l, l, w, 0.05, 0.01, 0, c[0], c[1], c[2]); } }
  // 大招开场的机体特写
  closeup(c, fh, rt, k, t, A, star) { this.rig.cine = { snap: t < 0.05, pos: c.clone().addScaledVector(fh, lerp(36, 26, k)).addScaledVector(rt, lerp(-16, 3, k)).addScaledVector(UP, lerp(-10, 2, k)), look: c.clone().addScaledVector(UP, 3).addScaledVector(rt, 6), fov: 44, roll: lerp(0.16, -0.05, k) }; if (t > 0.5 && !A.eye) { A.eye = true; this.p.boneWorld('head', 0, 0.6, 1.1, _a); this.fx.sparks.star(_a, 15, star, 0.45); this.au.play('ready'); } }
  // 大招落点：有敌人就砸在它脚下，否则取准星方向、至少离机体 min 米
  ultSpot(min, ahead) { const t = this.C.ultFoe(), p = this.p.pos; if (t) return V3(t.p.x, 0, t.p.z); const e = this.ground(1000); return e.distanceTo(p) < min ? V3(p.x, 0, p.z).add(ahead) : e; }
  ultBegin(run, cn, en, pose, extra = {}) { const p = this.p, f = this.rig.dir.clone(); this.st.energy = 0; this.C.cast('ult'); this.st.move('ult'); this.locks.length = 0; if (p.pos.y - (p.floor ?? 0) < 60) p.vel.y = 90; const A = this.begin('ult', run, { wings: true, ownVel: true, st: 0, pose, stiff: 150, zeta: 0.8, leanK: 0, yaw: Math.atan2(f.x, f.z), dir: f, move: 0, tick: 0, trail: [], c: V3(), rot: 0, w: 1, ...extra }); p.grounded = false; this.g.ultStart(); this.au.play('ultStart'); this.g.caption(cn, en, 'big'); this.g.flash([1, 1, 1], 0.5, 0.3); return A; }
  ultHold(A, dt, rise = 60) { const p = this.p; p.vel.multiplyScalar(Math.exp(-3.5 * dt)); if (A.t < 0.9 && p.pos.y - p.floor < 90) p.vel.y = rise; this.backOff(A); return p.center(A.c); }
  // 离敌人太近时边升空边后撤，免得大招把自己也罩进去
  backOff(A) { const p = this.p, t = this.C.ultFoe(); if (!t || A.t > 2.9) return; const dx = p.pos.x - t.p.x, dz = p.pos.z - t.p.z, d = Math.hypot(dx, dz) || 1; if (d < 430) { const v = Math.min(150, (430 - d) * 1.3); p.vel.x = dx / d * v; p.vel.z = dz / d * v; } }
  ultEnd() { this.ultK = 0; this.rig.cine = null; this.end(); this.g.ultEnd(); }
}
