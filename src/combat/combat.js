// 战斗核心：瞄准、锁定、命中结算、光束破坏、大范围爆轰。具体招式在各机体的武器文件里（bai.js、liu.js、xuan.js）。
// 每个招式是一段小状态机（act），通过 player.action 接管机体姿态。
import * as THREE from 'three';
import { clamp, damp, smooth, rand, pick, wrapPi } from '../util.js';
import { settings } from '../config.js';
import { SKILLS, FREE, budget } from '../run/rules.js';
import { BaiKit } from './bai.js';
import { LiuKit } from './liu.js';
import { XuanKit } from './xuan.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V3(), _b = V3(), _c = V3(), _d = V3();

const KEYS = [['M2', 'missile'], ['KeyR', 'missile'], ['KeyQ', 'wave'], ['KeyE', 'cannon'], ['KeyG', 'meteor']];

export class Combat {
  constructor(game) {
    Object.assign(this, { g: game, p: game.player, fx: game.fx, city: game.city, lm: game.landmarks, tg: game.targets, rig: game.rig, au: game.audio, st: game.style });
    this.up = {}; this.cdRate = 1; this.aimO = V3(); this.act = null; this.locks = []; this.locking = false; this.lockT = 0; this.cd = { missile: 0, wave: 0, cannon: 0, meteor: 0 }; this.hs = {}; this.trk = null; this.brk = 0; this.hand = 0; this.asK = 0; this.deny = {}; this.pop = {}; this.aim = V3(); this.aimT = null; this.aimDist = 600; this.ch = 0; this.ultK = 0; this.kits = [];
    this.p.mechs.forEach((_, i) => this.install(i));
  }
  install(i) { const Kit = [XuanKit, LiuKit, BaiKit][i]; this.kits[i] = new Kit(this); }
  get kit() { return this.kits[this.p.mi]; }
  // 大招演出从起手到最后一击：世界静止，只有机体和它的招式在动
  get still() { return this.act?.name === 'ult' && !this.act.final; } get ulting() { return this.act?.name === 'ult'; }

  // ---- 冷却和伤害额度 ----
  coolOf(k) { return (this.g.run?.on ? SKILLS[this.p.mi][k].cd : FREE[this.p.mi][k]) || 0; }
  // 每次出招调用一次：开始冷却，并给每个敌人补满这一招的伤害额度
  cast(k, charge = 1) { const R = this.g.run, S = SKILLS[this.p.mi][k]; if (k !== 'ult') this.cd[k] = this.coolOf(k); this.hs[k] = S.h; this.hs[k + 'N'] = this.kit.names.find((n) => n[0] === k)?.[1]; if (!R?.on) return; const d = budget(S, charge, !!this.up[k]); for (const q in R.beasts) R.beasts[q].soak.load(k, d); for (const n of R.nests) n.soak.load(k, d); }
  cut(sec) { for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - sec); }

  // ---- 跟踪模式：自动盯住一个敌人，镜头跟过去，招式也都朝它去 ----
  // 目标可以是巨兽、巢柱（有 parts），也可以是单个的小怪或战舰
  live(o) { return o.parts ? o.on && !o.dead && (o.awake ?? true) && o.parts.some((t) => t.on) : o.on && o.fall < 0; }
  foes() { const R = this.g.run, L = R?.on ? [...Object.values(R.beasts), ...R.nests] : []; for (const t of this.tg.list) if (!t.own) L.push(t); return L.filter((o) => this.live(o)); }
  partOf(o) { if (!o.parts) return o; const c = this.p.center(_a); let b = null, bs = 1e9; for (const t of o.parts) { if (!t.on) continue; const s = t.p.distanceTo(c) - (t.weak ? 62 * (o.S || 1) : 0) - (t === this.trk?.t ? 16 : 0); if (s < bs) { bs = s; b = t; } } return b; }
  seek(cone, skip = null) {
    const o = this.rig.pos, f = this.rig.dir, L = this.foes(), hot = L.some((q) => q.state && !q.shield && q.D < 900); let best = null, bs = 1e9;
    for (const q of L) { if (q === skip) continue; const t = q.parts ? this.partOf(q) : q; if (!t) continue; const d = _b.subVectors(t.p, o).length(), an = Math.acos(clamp(_b.dot(f) / d, -1, 1)) * 57.3; if (an > cone || d > (q.state ? 1100 : q.parts ? 800 : t.kind === 'ship' ? 1500 : 480)) continue; const s = an + d * 0.03 + (q.state ? (q.shield ? 25 : -40) : q.parts ? -12 : t.kind === 'ship' ? -5 : hot ? 45 : 4); if (s < bs) { bs = s; best = q; } }
    return best;
  }
  setTrack(o) { if (!o) { this.trk = null; return; } const t = this.partOf(o); this.trk = { o, t, p: t.p.clone(), age: 0 }; this.au.play('lockStart'); }
  toggleTrack() { settings.track = !settings.track; this.trk = null; this.brk = 0; this.au.play(settings.track ? 'ready' : 'ui'); this.g.hud.toast(settings.track ? '跟踪模式：开。镜头和招式会追着敌人' : '跟踪模式：关。招式朝准星方向打', true); }
  // 每帧更新锁定；用力甩鼠标可以挣脱，松手后镜头再慢慢转回去
  follow(dt, dx, dy, on) {
    if (!settings.track || !on) { if (!on || !settings.track) this.trk = null; return; } const T = this.trk, R = this.rig; this.brk = Math.max(0, this.brk - dt); if (Math.hypot(dx, dy) > 0.004) this.hand = 0.4; else this.hand -= dt;
    if (T) { const t = this.live(T.o) ? this.partOf(T.o) : null, d = t ? t.p.distanceTo(this.p.pos) : 0; if (!t || d > (T.o.state ? 1300 : T.o.parts ? 950 : t.kind === 'ship' ? 1700 : 560)) this.trk = null; else { T.t = t; T.age += dt; T.p.lerp(t.p, 1 - Math.exp(-(T.p.distanceTo(t.p) > 60 ? 9 : 16) * dt)); } }
    if (!this.trk) { if ((this.skT = (this.skT || 0) - dt) < 0) { this.skT = 0.12; // 手指拖开镜头时不抢回目标，重新开火时优先捕捉准星附近的敌人。
      const assist = this.g.touch && (this.g.input.held('M0') || this.g.input.held('M2'));
      const o = this.seek(assist && (this.brk > 0 || this.hand > 0) ? 28 : this.brk > 0 ? 12 : 62); if (o) this.setTrack(o); } this.asK = 0; return; }
    // 小怪只让招式追踪，不转镜头；高速赶路时也不拉镜头
    const big = !!T?.o.parts, d = _b.subVectors(this.trk.p, R.pos), H = Math.hypot(d.x, d.z), ey = wrapPi(Math.atan2(d.x, d.z) - R.yaw), ep = clamp(Math.atan2(d.y, H), -1.1, 1.0) - R.pitch; if (this.hand > 0 && Math.abs(ey) > 0.75) { this.trk = null; this.brk = 2.5; return; }
    if (!big) { if (Math.abs(ey) > 1.1) this.trk = null; return; } this.asK = damp(this.asK, this.hand > 0 ? 0.06 : 1, this.hand > 0 ? 14 : 5, dt); const k = (1 - Math.exp(-7 * dt)) * this.asK * smooth(18, 70, H), M = (3.0 + 4.0 * smooth(0.6, 1.5, Math.abs(ey))) * dt; R.yaw += clamp(ey * k, -M, M); R.pitch = clamp(R.pitch + clamp(ep * k, -M * 0.8, M * 0.8), -1.35, 1.35);
  }
  // 大招的落点：优先砸在锁定的、准星指着的或正在交手的敌人身上
  ultFoe() { const o = this.trk?.o ?? this.aimT?.own ?? this.g.run?.fighting; return o && this.live(o) ? this.partOf(o) : null; }
  begin(name, run, o) { this.act = { name, run, t: 0, ...o }; this.p.action = this.act; return this.act; }
  end() { this.act?.stop?.(); this.act = null; const p = this.p; p.action = null; p.camPull = p.camFov = p.camUp = 0; p.camSide = undefined; this.chSnd?.stop(); this.chSnd = null; }

  // 准星所指的世界坐标；准星附近有空中目标时自动吸附
  aimAt() {
    if (this.trk) { const T = this.trk; this.aimT = T.t; this.aimO.set(0, 0, 0); this.aim.copy(T.p); this.aimDist = T.p.distanceTo(this.p.pos); return this.aim; }
    const r = this.rig, d = r.dir; _b.copy(r.pos).addScaledVector(d, r.dist * 0.9); let L = this.city.raycast(_b, d, 3200), best = null, bs = 1e9; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const k = _c.subVectors(t.p, _b).dot(d); if (k < 20 || k > L + t.r) continue; const off = _c.addScaledVector(d, -k).length(), big = t.own; if (off < (big ? t.r * 1.05 + k * 0.006 : t.r * 1.2 + k * 0.014)) { const s = big ? 1e4 + k + off * 2 - (t.weak ? t.r * 1.5 : 0) : k; if (s < bs) { best = t; bs = s; this.aimK = k; } } }
    if (best) L = this.aimK;
    this.aimT = best; this.aimDist = L; this.aimO.set(0, 0, 0); if (best && !best.own) this.aim.copy(best.p); else this.aim.copy(_b).addScaledVector(d, L); if (best?.own) this.aimO.subVectors(this.aim, best.p).clampLength(0, best.r * 0.8); return this.aim;
  }
  // 球形命中：楼、塔、空中目标一起结算
  hit(p, r, kind, { dmg = 1, force = 70, tr = r } = {}) { const n = this.city.damageSphere(p, r, { force }), k = this.tg.blast(p, tr, dmg, kind), l = this.lm.hurt((x, y, z) => Math.hypot(x - p.x, y - p.y, z - p.z) - r, dmg * 0.5); if (n || k || l) this.g.gain(kind, n + k * 6 + l * 2); return n + k + l; }

  update(dt, inp) {
    if (this.p.sub) inp = null; this.aimAt(); for (const k in this.cd) { const was = this.cd[k]; this.cd[k] = Math.max(0, was - (this.still ? 0 : dt) * this.cdRate); if (was > 0 && !this.cd[k] && this.coolOf(k) > 3) { this.pop[k] = 1; this.au.play('cdReady', null, { missile: 1, wave: 1.12, cannon: 1.26, meteor: 1.5 }[k]); } } const A = this.act, K = this.kit, soft = !A || A.soft || (A.st === 'cool' && A.s > 0.12);
    if (inp) for (const [c, k] of KEYS) if (this.cd[k] > 0.25 && inp.take(c, 0.05)) { this.deny[k] = 1; this.au.play('deny'); }
    if (inp && soft) {
      if (this.st.energy >= 100 && inp.take('KeyF', 0.6)) this.swap(() => K.startUlt()); else if (inp.held('KeyE') && this.cd.cannon <= 0) this.swap(() => K.startE()); else if (inp.held('KeyQ') && this.cd.wave <= 0) this.swap(() => K.startQ()); else if (this.cd.meteor <= 0 && inp.take('KeyG', 0.6)) this.swap(() => K.startG()); else if (inp.held('M0') && A?.name !== 'bolt') this.swap(() => K.startBolt());
    }
    if (this.act) { this.act.t += dt; this.act.run(this.act, dt, inp); }
    if (inp && !(this.act && ['ult', 'cannon'].includes(this.act.name))) this.lockOn(dt, inp); else if (this.locking) { this.locking = false; this.locks.length = 0; }
    this.fx.bolts.begin(); for (const k of this.kits) k?.update(dt, k === K); this.g.run?.shots.update(this.still ? 0 : dt); this.fx.bolts.flush();
    const p = this.p; if (p.boosting) for (const t of this.tg.list) if (t.on && t.kind === 'drone' && t.p.distanceTo(_a.set(p.pos.x, p.pos.y + 9, p.pos.z)) < t.r + 9) { this.tg.hurt(t, 9, 'smash'); this.rig.shake(0.25); }
  }
  swap(fn) { if (this.act) this.end(); fn(); }

  // ---- 锁定：三台机体共用，松开后由各自的武器结算 ----
  lockOn(dt, inp) {
    if (this.cd.missile > 0) { this.locking = false; this.locks.length = 0; return; }
    if (inp.held('M2') || inp.held('KeyR')) {
      if (!this.locking) { this.locking = true; this.locks.length = 0; this.lockT = 0; this.lockHeld = 0; this.au.play('lockStart'); } this.lockHeld += dt; this.lockT -= dt; let n = 0;
      while (this.lockT <= 0 && this.locks.length < 60 && n++ < 3) { this.lockT += Math.max(0.018, 0.07 - this.lockHeld * 0.03); const l = this.pickLock(); if (l) { this.locks.push(l); this.au.play('lock', null, 1 + this.locks.length * 0.010); } }
    } else if (this.locking) { this.locking = false; this.cast('missile'); this.kit.release(this.locks.splice(0)); }
  }
  pickLock() {
    if (this.trk && Math.random() < 0.85) { const o = this.trk.o, L = o.parts ? o.parts.filter((t) => t.on && t.r > 8) : [o], t = o.parts && Math.random() < 0.5 ? this.trk.t : pick(L); if (t) return { t, o: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(t.r * 0.6) }; }
    const o = this.rig.pos, f = this.rig.dir, cnt = new Map(); for (const l of this.locks) if (l.t) cnt.set(l.t, (cnt.get(l.t) || 0) + 1); let best = null, bs = 1e9; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const n = cnt.get(t) || 0; if (n >= t.cap) continue; const l = _b.subVectors(t.p, o).length(), k = _b.dot(f) / l; if (l > 1700 || k < 0.80) continue; const s = (1 - k) * 1200 + l * 0.12 + n * 60; if (s < bs) { bs = s; best = t; } }
    if (best && ((this.g.touch && settings.track) || Math.random() < 0.7)) return { t: best, o: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(best.r * 0.6) };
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
    p.y = Math.max(3, p.y); const near = 1 - smooth(300, 1500, p.distanceTo(this.p.pos)); this.fx.bigBlast(p, R, o); const U = kind === 'ult'; this.g.flash([1, 0.93, 0.82], (U ? 0.35 : 0.16) + near * (U ? 0.4 : 0.2), 0.28); this.g.expose((U ? 0.35 : 0.14) + near * (U ? 0.35 : 0.16)); if (U) { this.g.hitstop(0.045); this.g.slowmo(0.45, 0.55); } this.rig.fovKick += (U ? 10 : 4) + near * (U ? 10 : 4); this.hit(p, R * 0.74, kind, { dmg: U ? 999 : 14, force: 150, tr: R * 1.7 });
    const N = 12, Rt = R * 0.74; for (let i = 1; i <= N; i++) this.fx.after(i * reach / N / 400, () => { const a = Rt + (reach - Rt) * (i - 1) / N, b = Rt + (reach - Rt) * i / N, k = 1 - i / (N + 1), C = this.city, O = C.o; this.fx.dmg?.stamp(p.x, p.z, b * 1.5, 0, 1); let n = 0, m = 0; for (const h of C.near(p.x, p.z, b, []).slice()) { const dx = O.x[h] - p.x, dz = O.z[h] - p.z, d = Math.hypot(dx, dz); if (d < a - 6 || d > b || Math.random() > k * 1.25 + 0.05 || m > 30) continue; m++; const t = Math.min(0.45, 14 / (d + 1)), q = V3(O.x[h] - dx * t, clamp(p.y * 0.3, 5, 26), O.z[h] - dz * t); n += C.damageSphere(q, 7 + 13 * k, { force: 70, heat: i < 4 }); if (m % 5 === 0) this.fx.dust(q, 13, 2); } if (n) this.g.gain(kind, n * 0.2); });
  }

}

