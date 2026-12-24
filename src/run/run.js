// 一局的主控：三处巢穴 → 日落 → 沧溟 → 结算。管流程、计时、装甲、强化和演出镜头；具体规则在 rules.js。
import * as THREE from 'three';
import { SUNSET, Vitals, sky, daylight, draft, settle, merge, loadRecord, saveRecord } from './rules.js';
import { UPS } from './ups.js';
import { Shots, TEAL } from '../foe/shots.js';
import { Nest, Beacon } from '../foe/nest.js';
import { Beast } from '../foe/beast.js';
import { SUN0 } from '../gfx/core.js';
import { TOUCH } from '../device.js';
import { settings } from '../config.js';
import { MECHS } from '../mech/player.js';
import { clamp, damp, lerp, smooth, rand, TAU } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V3(), _b = V3();
// 第一次遇到时告诉玩家怎么打
const EK = 0.34; // 一局之中大招能量的积攒速度，自由飞行是 1
const HOW = { horn: '裂角只会贴地冲撞和飞扑，引它撞上巢柱，它会把自己撞晕', saw: '锯背钻地时打背鳍；脚下出现光圈就立刻闪开', crown: '悬冠会飞，打破它的甲就能把它击落' };
export const SITES = [{ cn: '新宿', en: 'Shinjuku', ll: [139.6965, 35.6908], beast: 'horn' }, { cn: '涩谷', en: 'Shibuya', ll: [139.7005, 35.6592], beast: 'saw' }, { cn: '东京铁塔', en: 'Tokyo Tower', ll: [139.7490, 35.6562], beast: 'crown' }];

export class Run {
  constructor(g) {
    this.g = g; this.on = false; this.state = 'off'; this.up = {}; this.owned = []; this.held = []; this.pops = []; this.chain = { v: 0, t: 9, b: 0 }; this.mul = 1; this.level = 0; this.inv = this.buff = this.dodgeT = this.dashCd = 0; this.vit = new Vitals(); this.record = loadRecord(); this.shots = new Shots(g); this.nests = []; this.beacons = Array.from({ length: 4 }, () => new Beacon(g.fxScene)); this.beasts = {}; const M = g.world.M;
    this.sites = SITES.map((s, i) => { const [x, z] = M.ll(...s.ll); return { ...s, i, x, z, done: false, nests: [], b: null }; }); this.sea = this.deep(M); this.dusk = this.night = 0; this.day = settings.sky === 'day' ? 1 : 0;
  }
  // 巨兽和巢柱的模型在后台现算，算好了才装进来；标题页和自由飞行用不到它们，不必等
  arm() {
    const g = this.g; for (let i = 0; i < 9; i++) this.nests.push(new Nest(g, i)); for (const k of ['horn', 'saw', 'crown', 'abyss']) this.beasts[k] = new Beast(g, k);
    this.sites.forEach((s, i) => { s.nests = this.nests.slice(i * 3, i * 3 + 3); s.b = this.beasts[s.beast]; }); g.targets.add([...this.nests.flatMap((n) => n.parts), ...Object.values(this.beasts).flatMap((b) => b.parts)]);
  }
  // 沧溟站起来的地方：离彩虹桥近、四周都是深水
  deep(M) { const [cx, cz] = M.ll(139.7655, 35.6400); let b = [-1e9, cx, cz]; for (let x = cx - 2200; x <= cx + 2200; x += 110) for (let z = cz - 2200; z <= cz + 2200; z += 110) { let r = 0; while (r < 460) { let ok = true; for (let k = 0; ok && k < 12; k++) ok = M.isWater(x + Math.cos(k * 0.5236) * r, z + Math.sin(k * 0.5236) * r); if (!ok) break; r += 50; } const s = r - Math.hypot(x - cx, z - cz) * 0.12; if (r >= 180 && s > b[0]) b = [s, x, z]; } const [, X, Z] = b, B = this.g.landmarks.rb, ux = Math.cos(B.ang), uz = Math.sin(B.ang); let a = 0, bs = -1e9; // 出海镜头的方位：水面开阔、不被桥挡住，并且背景正好是晚霞
    for (let i = 0; i < 36; i++) { const t = i / 36 * TAU, dx = Math.sin(t), dz = Math.cos(t); let r = 0, br = 1e9; while (r < 600 && M.isWater(X + dx * r, Z + dz * r)) r += 30; for (let d = 60; d < 520; d += 40) { const px = X + dx * d - B.x, pz = Z + dz * d - B.z, k = clamp(px * ux + pz * uz, -430, 430); br = Math.min(br, Math.hypot(px - ux * k, pz - uz * k)); } const s = Math.min(r, 540) + Math.min(br, 160) * 2 - (dx * SUN0.x + dz * SUN0.z) * 260; if (s > bs) { bs = s; a = t; } } return { cn: '东京湾', en: 'Tokyo Bay', x: X, z: Z, a }; }
  get active() { return this.g.player.mi; } get hot() { return this.on && !this.cine && (this.state === 'sortie' || this.state === 'boss') && this.g.mode === 'play' && !this.g.combat.ulting; } get heat() { return 1 + 0.22 * this.level; } get fighting() { return Object.values(this.beasts).find((b) => b.awake || b.state === 'die'); }

  // ---------- 开局与收场 ----------
  start() {
    const g = this.g; this.stop(); Object.assign(this, { on: true, state: 'sortie', t: 0, time: 0, left: SUNSET, saved: 0, level: 0, sitesDone: 0, up: {}, owned: [], mul: 1, inv: 1.5, buff: 0, dodgeT: 0, dashCd: 0, vit: new Vitals(), result: null, dealt: 0, dodges: 0, tut: {} }); g.combat.up = this.up; g.combat.cdRate = 1; g.style.reset(); g.style.eK = EK; g.style.best = g.style.bestRank = 0; g.targets.setWild(this);
    for (const s of this.sites) { s.done = s.lost = false; this.flatten(s.x, s.z, 105); const o = rand(TAU); s.nests.forEach((n, i) => { let a = o + i / 3 * TAU, x, z; for (let k = 0; k < 8; k++) { x = s.x + Math.sin(a) * 185; z = s.z + Math.cos(a) * 185; if (!g.city.isSea(x, z)) break; a += 0.4; } this.flatten(x, z, 34); n.place(x, z); }); s.b.place(s.x, s.z, 0); s.b.shield = true; } g.fx.clear(); g.hud.runStart(this);
  }
  stop() { const g = this.g; this.on = false; this.state = 'off'; if (this.cine) g.hud.ult(false); this.cine = null; this.held.length = 0; this.shots.clear(); this.pops.length = 0; this.chain.v = 0; this.ultD = null; this.wasStill = false; g.combat.trk = null; for (const k in g.combat.cd) g.combat.cd[k] = 0; this.nests.forEach((n) => n.off()); this.beacons.forEach((b) => b.hide()); Object.values(this.beasts).forEach((b) => b.off()); this.up = {}; g.combat.up = this.up; g.combat.cdRate = 1; g.style.eK = 1; this.mul = 1; g.player.facing = false; this.dusk = this.night = 0; this.sky(); if (g.targets.wild) g.targets.setWild(null); g.rig.cine = null; g.rig.cineW = 0; g.hud.runStop(); }
  // 巢穴周围的楼早就被踩平了
  flatten(x, z, r) { const C = this.g.city, L = C.near(x, z, r, []).slice(); for (const k of L) if (Math.hypot(C.o.x[k] - x, C.o.z[k] - z) < r + Math.min(C.o.w[k], C.o.d[k]) * 0.4) C.vanish(k, 0, 0, 0, false); for (let i = 0; i < 5; i++) this.g.fx.dmg?.stamp(x + rand(-r, r) * 0.5, z + rand(-r, r) * 0.5, r * rand(0.5, 1), 0.7, 0.8, 1, 0.3); }
  show(on) { this.shots.show(on); if (this.nests[0]) this.nests[0].m.visible = on; this.beacons[0].m.visible = on; for (const b of Object.values(this.beasts)) { b.B.mesh.visible = on; if (on) { b.pos.copy(this.g.player.pos).add({ x: 0, y: 0, z: 260 }); b.yaw = 0; b.S && b.rig.snap(); b.B.root.position.copy(b.pos); b.B.root.updateMatrixWorld(true); b.beam.set(b.pos, V3(0, 0, 1), 10, 1, 0.01); b.rays.forEach((r) => r.set(b.pos, V3(0, 0, 1), 10, 1, 0.01)); } else b.off(); } if (!on) this.nests[0]?.off(); }

  // ---------- 玩家受伤 ----------
  hurt(d, from, { knock = 0, lift = 0, kind = '' } = {}) {
    const g = this.g, P = g.player; if (!this.hot || this.inv > 0 || g.swapT || g.combat.act?.name === 'ult') return false; if (this.dodgeT > 0) { this.perfect(); return false; }
    d *= 1.12 + 0.12 * this.level; this.vit.hit(this.active, d); this.inv = kind === 'beam' ? 0.16 : 0.42; const c = P.center(_a), v = _b.subVectors(c, from); v.y *= 0.4; v.normalize(); if (knock) P.vel.addScaledVector(v, knock); if (lift) P.vel.y += lift; P.grounded = false; P.glt = Math.max(P.glt, d > 14 ? 0.55 : 0.15); g.rig.shake(clamp(0.25 + d * 0.022, 0, 0.9)); g.fx.burst(c, 14 + d, 90, TEAL, null, 1, 0.14, 0.5); g.fx.sparks.star(c, 7 + d * 0.25, [0.35, 2, 1.5], 0.12); g.audio.play(d > 14 ? 'hurtBig' : 'hurt'); g.style.v *= 0.88; g.hud.hurt(from, d); if (d > 14) g.expose(0.15);
    if (!this.vit.alive(this.active)) this.wreck(); else if (!this.tut.dodge) { this.tut.dodge = true; g.hud.toast((TOUCH ? '快被打中时点一下「急闪」，可以完全躲开' : '快被打中时点按 Shift 急闪，可以完全躲开')); } return true;
  }
  wreck() {
    const g = this.g, P = g.player, c = P.center(V3()), n = this.vit.next(this.active), name = MECHS[this.active].name; g.fx.explosion(c, 34, { air: true }); g.fx.shells.spawn(c, 6, 90, 0.6, [4, 2, 1]); g.fx.warp.shock(c, 8, 170, 0.8, 0.05); g.audio.play('wreck'); g.slowmo(0.6, 0.3); g.flash([1, 0.8, 0.7], 0.5, 0.4); this.shots.wipe(c, 260); g.combat.locks.length = 0;
    if (n < 0) { this.state = 'lost'; this.t = 0; this.inv = 99; if (g.combat.act) g.combat.end(); P.mech.show(false); P.flames.mesh.visible = false; for (let i = 0; i < 6; i++) g.fx.after(i * 0.12, () => g.fx.explosion(V3(c.x + rand(-12, 12), c.y + rand(-9, 9), c.z + rand(-12, 12)), rand(14, 28), { air: true })); g.caption('全机损毁', 'ALL UNITS LOST'); return; }
    this.inv = 2.8; g.swapMech(n); g.hud.toast(`「${name}」损毁，换上「${MECHS[n].name}」`, true);
  }
  dash() { if (!this.on || this.dashCd > 0) return; this.dodgeT = this.up.ghost ? 0.5 : 0.34; this.dashCd = this.up.ghost ? 0.6 : 0.85; }
  perfect() { if (this.perf > 0) return; const g = this.g, c = g.player.center(V3()); this.perf = 0.8; this.inv = 0.5; this.dodges++; this.buff = this.up.ghost ? 7 : 4; g.style.energy = Math.min(100, g.style.energy + 12); if (this.up.echo) g.combat.cut(5); g.gain('dodge', 30); g.slowmo(0.42, 0.3); g.audio.play('dodge'); g.fx.sparks.star(c, 60, [2.2, 3, 3.4], 0.35); g.fx.warp.shock(c, 4, 120, 0.6, 0.045); g.fx.bars(c, 26, 14, 0.4); g.hud.caption('极限闪避', 'PERFECT DODGE'); }
  power(o) { return this.mul * (this.buff > 0 ? 1.5 : 1) * (this.up.hunt && o?.max && o.hp < o.max * 0.4 ? 1.4 : 1); }
  // 暴击：[是否暴击, 伤害倍率]
  crit() { const c = Math.random() < 0.12 + (this.up.crit ? 0.2 : 0); return [c, c ? (this.up.crit ? 1.9 : 1.6) : 1]; }
  // 命中：记总伤害、连续伤害，并在命中点弹出数字
  struck(v, weak, by, q, who, cr) { this.dealt += v; const c = this.chain; if (c.t > 2.2) c.v = 0; c.v += v; c.t = 0; c.b = 1; if (q) this.pop(v, weak, by, q, who, cr); if (this.ultD && by === 'ult') { this.ultD.v += v; this.ultD.b = 1; } const m = this.mark ??= { t: 9, w: 0 }; m.t = 0; if (weak) m.w = 0.25; if (weak && this.up.feed) this.vit.heal(this.active, v * 0.012); this.foeHit = 1; }
  // 同一招的连续命中滚成一个越涨越大的数字，不会糊成一片
  pop(v, weak, by, q, who, cr) { const L = this.pops, big = by !== 'bolt', m = L.find((x) => !x.text && x.by === by && x.who === who && x.idle < (big ? 0.55 : 0.3) && x.t < (big ? 4 : 1.2)); if (m) { m.v += v; m.idle = 0; m.bump = 1; m.weak ||= weak; if (cr) m.cr = 0.7; m.p.lerp(q, 0.12); return; } if (L.length > 16) L.shift(); const n = L.filter((x) => !x.text && x.by !== 'bolt' && x.idle < 0.6).length; L.push({ v, weak, by, who, name: big ? this.g.combat.hs[by + 'N'] : '', p: q.clone(), t: 0, idle: 0, bump: 1, cr: cr ? 0.7 : 0, x: big ? rand(-30, 30) : rand(-70, 70), y: big ? -96 - n * 78 : rand(-8, 26), sh: !!who?.shield }); }
  say(text, q, col, size = 34) { this.pops.push({ text, col, size, p: q.clone(), t: 0, idle: 0, bump: 1, x: 0 }); }
  broke(b, q) { this.g.style.energy = Math.min(100, this.g.style.energy + 10); this.say('破甲！', q, '#ffb347', 78); if (this.up.reset) { this.g.combat.cut(99); this.g.hud.toast('破势：所有冷却清零', true); } this.g.hud.toast(b.id === 'crown' ? '「悬冠」被打落，趁它爬起来之前猛攻' : `「${b.name}」破甲，伤害提高`, true); this.shots.wipe(b.c, 200); }
  dizzy(b, nest) { if (nest) this.g.hud.toast('「裂角」撞碎巢柱，把自己撞晕了', true); }
  downed(t) { if (t) this.pops.filter((q) => q.text === '击破').length < 2 && this.say('击破', t.p, '#8ff0d4', 26); this.vit.heal(this.active, this.up.feed ? 3 : 1.4); }
  hold(b, r) { r.by = b; this.held.push(r); } unhold(b, r) { this.held = this.held.filter((h) => (r ? h !== r : h.by !== b)); }
  // 骨鳐群围着附近还没打下的巢穴飞；沧溟出现后围着它飞
  swarmAt(i, P) { const b = this.beasts.abyss; if (b.awake) return i < 3 ? b.pos : null; const s = this.nearest(P); return s && s.d < 1700 && i < 3 + this.level ? s.s : null; }
  nearest(P) { let r = null; for (const s of this.sites) { if (s.done || s.lost) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (!r || d < r.d) r = { s, d }; } return r; }
  canWake() { return this.hot && this.g.combat.act?.name !== 'ult'; }

  // ---------- 战斗事件 ----------
  woke(b) { const s = this.sites.find((q) => q.b === b); if (s) { const k = b.hp / b.max; b.level = this.level; b.max = b.spec.hp * (1 + 0.15 * this.level); b.hp = b.max * k; } if (this.g.combat.act?.name === 'ult') return; this.cine = { b, t: 0, T: 2.7, kind: 'wake', a: this.clearView(b) }; this.g.hud.ult(true); this.g.hud.foe(b); this.g.audio.play('alarm'); }
  nestDown(n) { const g = this.g, s = this.sites.find((q) => q.nests.includes(n)), L = s.nests.filter((q) => q.on && !q.dead).length; this.vit.heal(this.active, 4); g.gain('chain', 60); if (L) g.hud.toast(`击碎巢柱，还剩 ${L} 根`); else if (s.b.state !== 'die') { s.b.shield = false; g.hud.toast(`护体消失，「${s.b.name}」露出弱点`, true); if (s.b.awake) s.b.stumble(); } }
  staggered(b) { this.g.hud.toast(`「${b.name}」失去平衡，趁现在`, true); } enraged(b) { this.g.hud.toast(`「${b.name}」狂暴`, true); this.g.audio.play('alarm'); }
  dying(b) { this.shots.clear(); this.held.length = 0; this.inv = 6; if (b.spec.big) { this.cine = { b, t: 0, T: 6.4, kind: 'fall' }; this.g.hud.ult(true); this.g.targets.list.forEach((t) => { if (t.kind === 'drone' && t.on) this.g.fx.after(rand(0.3, 2.5), () => this.g.targets.hurt(t, 9, 'chain')); }); } }
  beastDown(b) {
    const g = this.g; if (b.spec.big) { this.state = 'won'; this.t = 0; g.gain('chain', 600); g.audio.play('win'); return; } const s = this.sites.find((q) => q.b === b); s.done = true; this.sitesDone++; this.level = this.sitesDone; for (const n of s.nests) if (n.on && !n.dead) g.fx.after(rand(0.2, 0.9), () => n.damage(26, 'chain', n.parts[0])), n.hp = 1; g.gain('chain', 260); for (let i = 0; i < 3; i++) this.vit.heal(i, i === this.active ? 30 : 22); this.state = 'clear'; this.t = 0; g.caption(s.cn + ' 夺回', s.en.toUpperCase() + ' RECLAIMED');
  }

  // ---------- 三选一 ----------
  openPick() { const g = this.g; this.choices = draft(UPS, this.owned); if (!this.choices.length) { this.afterPick(); return; } this.state = 'pick'; g.mode = 'pick'; g.input.clear(); if (g.combat.act && g.combat.act.name !== 'ult') g.combat.end(); g.audio.play('pickOpen'); g.hud.visible(false); g.hud.x.clearRect(0, 0, 1e5, 1e5); g.hud.pick(this.choices, this.active, this.sitesDone); }
  choose(i) { const c = this.choices?.[i], g = this.g; if (!c || this.state !== 'pick') return; this.take(c.id); g.audio.play('pick'); g.hud.pickDone(i); g.hud.visible(true); g.mode = 'play'; g.input.clear(); this.inv = 1.6; g.hud.caption(c.name[this.active], c.key ? '强化 ' + g.hud.rh.keyOf(c) : '强化完成'); this.afterPick(); }
  take(id) { const g = this.g; this.owned.push(id); this.up[id] = 1; if (id === 'armor') this.vit.raise(40); if (id === 'over') this.mul = 1.25; if (id === 'cool') g.combat.cdRate = 1 / 0.6; if (id === 'ult') { g.style.eK = EK * 1.6; g.style.energy = 100; } }
  afterPick() { if (this.sitesDone >= 3) { this.saved = this.left; this.sundown(); } else { this.state = 'sortie'; const n = this.nearest(this.g.player.pos); if (n) this.g.hud.toast(`下一处：${this.sites.filter((s) => !s.done).map((s) => s.cn).join('、')}`); } }
  sundown() { this.state = 'dusk'; this.t = 0; for (const s of this.sites) if (!s.done) { s.lost = true; s.b.leave(); s.nests.forEach((n) => n.leave()); } this.g.caption('日落', 'SUNSET'); this.g.audio.play('sunset'); this.shots.clear(); }

  finish(win) { const g = this.g; this.state = 'over'; const r = settle({ win, sites: this.sitesDone, left: this.saved, lost: this.vit.lost, taken: this.vit.taken, rank: g.style.bestRank, dodges: this.dodges }); Object.assign(r, { win, time: this.time, dodges: this.dodges, owned: this.owned.slice() }); [this.record, r.fresh] = merge(this.record, r); r.kept = saveRecord(this.record); r.rec = this.record; this.result = r; g.mode = 'result'; g.input.clear(); g.hud.result(r); if (document.pointerLockElement) document.exitPointerLock(); g.audio.play(win ? 'pick' : 'lose'); }

  // ---------- 每帧 ----------
  update(dt, rdt) {
    if (!this.on) { this.sky(rdt); return; } const g = this.g, P = g.player, C = g.combat, play = g.mode === 'play', still = C.still, real = rdt; if (C.ulting && !this.ultD && !C.act.final) this.ultD = { v: 0, b: 0, t: 0, name: C.kit.names[5][1] }; if (this.wasStill && !still) for (const k in this.beasts) this.beasts[k].thaw(); this.wasStill = still; if (C.ulting && !still) for (const k in this.beasts) { const b = this.beasts[k]; if (b.awake) b.stag = Math.max(b.stag, 1.1); } if (this.ultD) { const u = this.ultD; u.b = damp(u.b, 0, 8, rdt); if (!C.ulting && (u.t += rdt) > 1.6) this.ultD = null; } if (still) rdt = 0; // 大招演出时世界静止：计时、增伤、敌人全部停住
    this.inv = Math.max(0, this.inv - rdt); this.dodgeT = Math.max(0, this.dodgeT - rdt); this.dashCd = Math.max(0, this.dashCd - rdt); this.perf = Math.max(0, (this.perf || 0) - rdt); this.buff = Math.max(0, this.buff - rdt); { const c = this.chain; c.t += real; c.b = damp(c.b, 0, 9, real); for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i]; q.t += real; q.idle += real; q.cr = Math.max(0, q.cr - real); q.bump = damp(q.bump, 0, 11, real); if (q.idle > 0.95) this.pops.splice(i, 1); } } if (this.mark) { this.mark.t += rdt; this.mark.w = Math.max(0, this.mark.w - rdt); } this.foeHit = damp(this.foeHit || 0, 0, 9, rdt); this.t += rdt; if (play) { this.time += rdt; this.vit.rest(this.active, still ? 0 : dt); }
    for (const n of this.nests) n.update(dt); if (!still) for (const k in this.beasts) this.beasts[k].update(dt);
    if (this.state === 'sortie') { if (play && !this.cine && !C.ulting) { this.left -= rdt; if (this.left <= 0) { this.left = this.saved = 0; this.sundown(); } else if (this.left < 60 && !this.tut.late) { this.tut.late = true; g.hud.toast('离日落只剩一分钟', true); g.audio.play('alarm'); } } const n = this.nearest(P.pos); if (n && n.d < 1500 && !this.tut.nest) { this.tut.nest = true; g.hud.toast('先击碎三根巢柱，巨兽才会失去护体'); } }
    else if (this.state === 'clear') { if (this.t > 3.6 && !C.ulting) this.openPick(); }
    else if (this.state === 'dusk') { if (this.t > 3.2 && !this.tut.bay) { this.tut.bay = true; g.hud.toast('海里的东西醒了，飞去东京湾', true); g.rig.shake(0.6); g.audio.play('groan', null, 0.6); } const d = Math.hypot(P.pos.x - this.sea.x, P.pos.z - this.sea.z); if (this.t > 7 && (d < 1350 || this.t > 100)) this.emerge(); }
    else if (this.state === 'won' || this.state === 'lost') { if (this.t > (this.state === 'won' ? 5.6 : 3.4)) this.finish(this.state === 'won'); }
    this.beacons.forEach((b, i) => { const s = i < 3 ? this.sites[i] : this.sea, on = i < 3 ? !s.done && !s.lost && this.state !== 'off' : this.state === 'dusk' && this.t > 3; b.k = damp(b.k || 0, on ? 1 : 0, 1.6, real); const d = Math.hypot(g.rig.cam.position.x - s.x, g.rig.cam.position.z - s.z); b.set(s.x, s.z, 12 + d * 0.010, b.k * smooth(260, 900, d)); });
    { const b = this.fighting; P.facing = !!b && b.D < 800; } this.movie(rdt); this.sky(real);
  }
  emerge() { const g = this.g, b = this.beasts.abyss, s = this.sea, P = g.player.pos; this.state = 'boss'; this.t = 0; if (Math.hypot(P.x - s.x, P.z - s.z) < 240) { const a = Math.atan2(P.x - s.x, P.z - s.z); P.x = s.x + Math.sin(a) * 260; P.z = s.z + Math.cos(a) * 260; } b.rise(s.x, s.z, s.a); g.hud.foe(b); if (g.combat.act && g.combat.act.name !== 'ult') g.combat.end(); this.cine = { b, t: 0, T: 6.7, kind: 'rise', a: b.yaw }; g.hud.ult(true); g.audio.play('alarm'); }
  wakeCam(b, a, k) { const S = b.S, f = V3(Math.sin(a), 0, Math.cos(a)); return V3(b.pos.x, (40 + 16 * k) * S, b.pos.z).addScaledVector(f, (136 - 18 * k) * S).addScaledVector(V3(f.z, 0, -f.x), (20 - 12 * k) * S); }
  // 苏醒镜头的方位：优先正面，沿途被楼挡住就换个角度
  clearView(b) { const C = this.g.city, h = b.at('head', [0, 78, 34], V3()); let best = b.yaw, bs = 1e9; for (let i = 0; i < 25; i++) { const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26, a = b.yaw + o, S = b.S; let hit = 0; for (const k of [0, 0.5, 1]) { const c = this.wakeCam(b, a, k), d = h.clone().sub(c), L = d.length(); if (this.g.landmarks.inside(c.x, c.y, c.z)) hit += 9; for (let t = -6; t < L - 34 * S; t += 7) if (C.solid(c.x + d.x / L * t, c.y + d.y / L * t, c.z + d.z / L * t)) hit++; } const s = hit * 10 + Math.abs(o); if (s < bs) { bs = s; best = a; } if (!hit) break; } return best; }
  // 演出镜头：苏醒、出海、倒下
  movie(rdt) {
    const m = this.cine, g = this.g; if (!m) return; m.t += rdt; const b = m.b, S = b.S, k = m.t / m.T, az = m.a ?? b.yaw, f = V3(Math.sin(az), 0, Math.cos(az)), r = V3(f.z, 0, -f.x), head = b.at('head', [0, 82, 34], V3()), snap = !m.cut; m.cut = true; this.inv = Math.max(this.inv, 0.6);
    if (m.kind === 'wake') g.rig.cine = { snap, pos: this.wakeCam(b, az, k), look: head.clone().add({ x: 0, y: -9 * S, z: 0 }), fov: 60 - 8 * k, roll: 0.05 - 0.05 * k };
    else if (m.kind === 'rise') { const q = smooth(0.12, 0.8, k); g.rig.cine = { snap, pos: V3(b.pos.x, 0, b.pos.z).addScaledVector(f, lerp(470, 330, k)).addScaledVector(r, lerp(-150, 90, k)).add({ x: 0, y: lerp(9, 34, k), z: 0 }), look: V3(b.pos.x, lerp(12, 128, q), b.pos.z), fov: lerp(50, 62, q), roll: -0.03 }; if (m.t > 4.4 && !m.name) { m.name = true; g.caption('沧溟', 'THE ABYSS', 'big'); } }
    else { const a = b.yaw + 0.9 + k * 0.5, R = 330; g.rig.cine = { snap, pos: V3(b.pos.x + Math.sin(a) * R, 70 + 60 * k, b.pos.z + Math.cos(a) * R), look: V3(b.pos.x, lerp(120, 40, smooth(0.35, 0.75, k)), b.pos.z), fov: 56, roll: 0.02 }; }
    if (m.t >= m.T) { this.cine = null; g.hud.ult(false); if (m.kind === 'wake' && HOW[b.id] && !this.tut[b.id]) { this.tut[b.id] = true; g.hud.toast(HOW[b.id], true); } g.rig.cine = null; g.rig.cineW = m.kind === 'wake' ? 0.7 : 0; if (m.kind === 'rise') g.hud.toast('最终目标：击沉「沧溟」', true); }
  }
  // 天色：选白天就从大白天开打；三处巢穴清完或时间将尽时，太阳落下、入夜
  sky(rdt = 9) {
    let y = settings.sky === 'day' ? 1 : 0, d = 0, n = 0; if (this.on) { const s = this.state; if (s === 'dusk') { const [a, b] = sky(this.left), y0 = y * daylight(this.left), k = smooth(y0 * 2.2, 6.5, this.t); y = y0 * (1 - smooth(0, 3.8, this.t)); d = lerp(a, 1.35, k); n = lerp(b, 1, k); } else if (['boss', 'won'].includes(s) || (s !== 'sortie' && s !== 'clear' && s !== 'pick' && this.night > 0.5)) { y = 0; d = 1.35; n = 1; } else { [d, n] = sky(this.left); y *= daylight(this.left); } }
    this.day += clamp(y - this.day, -rdt / 1.6, rdt / 1.6); const k = 1 - this.day; this.dusk = damp(this.dusk, d * k, 3, rdt); this.night = damp(this.night, n * k, 3, rdt); this.g.world.light(this.day, this.dusk, this.night);
  }
  get tension() { if (!this.on) return 0; if (this.beasts.abyss.awake) return 6; const b = this.fighting; return b ? (b.raged ? 5 : 4) : this.nearest(this.g.player.pos)?.d < 1500 ? 2 : 1; }
}
