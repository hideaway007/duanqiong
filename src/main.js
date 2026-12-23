import * as THREE from 'three';
import './ui/style.css';
import { installFog, G, SUN } from './gfx/core.js';
import { makeNoise2D, makeNoise3D } from './gfx/textures.js';
import { Post } from './gfx/post.js';
import { World } from './world/world.js';
import { SPOTS } from './world/places.js';
import { Flipbooks } from './fx/volume.js';
import { FX } from './fx/fx.js';
import { Player, MECHS } from './mech/player.js';
import { loadSkin } from './mech/skin.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { Combat } from './combat/combat.js';
import { Targets } from './combat/targets.js';
import { Style } from './combat/style.js';
import { AudioEngine } from './audio.js';
import { Hud } from './ui/hud.js';
import { settings, loadSettings, saveSettings } from './config.js';
import { clamp, damp, smooth, rand } from './util.js';

const $ = (s) => document.querySelector(s), pause = () => new Promise((r) => setTimeout(r, 0));
class Game {
  async load() {
    const step = async (k) => {
      if (window.dqBoot) window.dqBoot.step(k);
      else $('#load i').style.transform = `scaleX(${k})`;
      await pause();
    };
    loadSettings(); installFog(); await step(0.03);
    const canvas = $('#view'), r = this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false });
    r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0, 1, 2); this.fxScene = new THREE.Scene();

    // Decode the full model while preparing the world. Each GPU batch restores
    // the render target before yielding to the map builder and image decoder.
    const buildWorld = async () => {
      await step(0.08); G.noise.value = makeNoise2D(); await step(0.11);
      G.noise3.value = makeNoise3D(); await step(0.14);
      this.tmp = new THREE.Vector3();
      const books = new Flipbooks(r);
      this.fx = new FX(this.scene, this.fxScene, books);
      const bake = async () => { while (books.step(16) < 1) await pause(); };
      this.world = new World();
      await Promise.all([this.world.build(r, this.scene, this.fxScene, this.fx, step), bake()]);
    };
    await Promise.all([loadSkin(r), buildWorld()]);
    await step(0.90);
    const W = this.world; this.city = W.city; this.landmarks = W.landmarks; this.style = new Style(); this.audio = new AudioEngine(); this.rig = new CameraRig(innerWidth / innerHeight); Object.assign(this.fx, { city: this.city, dmg: W.dmg, traffic: W.traffic, ocean: W.ocean, cam: this.rig, audio: this.audio });
    this.player = new Player(this.scene, this.fxScene, this.fx, this.city); this.player.audio = this.audio; this.targets = new Targets(this.scene, this.fx, this.city, this.player); this.input = new Input(canvas); this.combat = new Combat(this); this.post = new Post(r); this.hud = new Hud(this);
    this.targets.onKill = (t, by) => this.gain(by || 'chain', { drone: 9, ship: 160 }[t.kind]); this.targets.onCrash = (p) => { this.fx.bigBlast(p, 80); this.city.damageSphere(p, 44, { force: 120 }); this.flash([1, 0.93, 0.82], 0.4, 0.3); this.gain('chain', 90); }; this.city.onScore = (n, chain) => { if (chain) this.gain('chain', n * 0.35); };
    this.player.onSmash = (n, p) => { this.style.move('smash'); this.gain('smash', n); this.rig.shake(0.26); if ((this.smashT ?? 0) <= 0) { this.smashT = 0.3; this.hitstop(0.035); this.audio.explosion(p, 16); this.fx.dust(p, 12, 6); this.fx.warp.shock(p, 5, 50, 0.4, 0.03); this.fx.burst(p, 20, 110, [9, 5, 2.4], null, 1, 0.12, 0.8); } this.player.vel.multiplyScalar(0.985); };
    this.player.onMorph = () => { this.mo = 1; this.expose(0.42); };
    this.player.onTower = (smash) => { if (!smash || (this.towT ?? 0) > 0) return; this.towT = 0.4; const p = this.player.center(new THREE.Vector3()); this.fx.burst(p, 60, 130, [12, 7, 3], null, 1, 0.14, 1); this.rig.shake(0.5); this.audio.explosion(p, 18); this.gain('smash', 12); this.landmarks.hurt((x, y, z) => Math.hypot(x - p.x, y - p.y, z - p.z) - 14, 2.5); };
    this.stops = []; this.scale = 1; this.fl = { c: [1, 1, 1], a: 0, d: 1, t: 1 }; this.ex = 1; this.hushT = 0; this.mode = 'title'; this.res = 0.85; this.ft = 16; this.real = 0; this.goto(0); this.swapMech(clamp(settings.mech | 0, 0, MECHS.length - 1), true); this.hud.mech(); this.resize(); addEventListener('resize', () => this.resize());
    $('#start').onclick = () => this.start(); $('#resume').onclick = () => this.start(); this.input.onLock = (l) => { if (!l && this.mode === 'play' && !this.input.fake) this.pause(); }; this.input.onEsc = () => { this.input.clear(); this.pause(); }; await step(0.93); await this.prewarm(step); await step(1); $('#load').classList.add('off'); delete window.dqBoot; $('#title').classList.remove('off'); r.setAnimationLoop((t) => this.frame(t)); return this;
  }
  // 启动时把每种特效都画一次，避免第一次出招时现场编译着色器而卡顿
  async prewarm(step) {
    const p = this.player.center(new THREE.Vector3()).add({ x: 0, y: 60, z: 0 }), F = new THREE.Vector3(0, 0, 1), C = this.combat, fx = this.fx; C.kits.forEach((k) => k.show(true)); this.player.mechs.forEach((m) => { m.show(true); m.bits.forEach((b) => { b.visible = true; }); }); fx.shells.L.forEach((s) => { s.m.visible = true; }); fx.debris.spawn(p.x, p.y, p.z, 0, 0, 0, 1, 0x888888, 1, 0); fx.debris.cars.put(p.x, p.y, p.z, 0, 0, 0, 1, 1, 1, 0x888888, 1); fx.smoke.add(p.x, p.y, p.z, 0, 0, 0, { life: 1, s0: 1, s1: 2, heat: 1 }); fx.warp.shock(p, 1, 4, 1, 0.001); const k = this.city.near(p.x, p.z, 400)[0]; if (k !== undefined) this.city.activate(k);
    for (const T of [fx.trails, fx.smokeTrails]) { const t = T.create({ life: 9 }); for (let i = 0; i < 4; i++) T.push(t, p.x + i * 4, p.y, p.z); T.end(t); } fx.bolts.begin(); fx.bolts.put(p, F, 5, 0.2, [1, 1, 1], 0.01); fx.bolts.flush(); this.rig.update(0.016, this.player, this.city); fx.update(0.016, this.rig.cam); this.city.update(0.016); const mats = [this.city.mFast, this.city.mCut];
    // Submit the shader programs together, before the first draw forces a wait.
    // Compile against the same offscreen targets as Post.render().
    const r = this.renderer, cam = this.rig.cam, post = this.post;
    if (r.extensions.has('KHR_parallel_shader_compile')) {
      const jobs = [];
      try {
        for (const [scene, target] of [[this.scene, post.A], [this.fxScene, post.B], [fx.smoke.scene, post.S], [fx.warp.scene, post.W]]) {
          r.setRenderTarget(target);
          jobs.push(r.compileAsync(scene, cam));
        }
      } finally { r.setRenderTarget(null); }
      await Promise.all(jobs);
    }
    await step(0.98);
    for (const a of [0, 1]) { this.world.update(0, this.rig.cam.position, this.rig.dir, this.renderer); this.city.chunks.forEach((c, i) => { if (c) c.mesh.material = mats[(i + a) % 2]; }); this.renderer.shadowMap.needsUpdate = true; this.render(); }
    C.kits.forEach((k) => k.show(false)); this.player.mechs.forEach((m) => m.show(false)); this.player.mech.show(true); fx.shells.L.forEach((s) => { s.m.visible = false; }); fx.clear(); this.rebuild(true); const gl = this.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  // ---- 画面节奏控制 ----
  hitstop(d) { this.stops.push({ d, s: 0.04 }); } slowmo(d, s) { this.stops.push({ d, s }); } flash(c, a, d) { Object.assign(this.fl, { c, a: a * settings.flash, d, t: 0 }); } hush(t) { this.hushT = t; }
  // 强光后镜头收光圈，再慢慢恢复
  expose(k) { this.ex = Math.min(this.ex, 1 - k); }
  // 换机体：先闪断消失，再以新机体显形；大招演出途中不能换
  swapMech(i, quiet = false) {
    const P = this.player, C = this.combat; if (i === P.mi || this.swapT || (C.act?.name === 'ult' && !quiet)) return; if (C.act) C.end(); C.locking = false; C.locks.length = 0; settings.mech = i; if (quiet) { P.setMech(i); this.hud?.mech(); return; } saveSettings(); P.glt = 1; this.audio.play('swap'); this.swapT = { i, t: 0.15 };
  }
  swapStep(dt) {
    const s = this.swapT, P = this.player; if (!s) return; P.glt = 1; if ((s.t -= dt) > 0) return; this.swapT = null; P.setMech(s.i); P.glt = 1.4; const c = P.center(new THREE.Vector3()), D = P.def.dash, fx = this.fx; fx.bars(c, 30, 11, 0.4); fx.sparks.star(c, 36, D.c.map((v) => v * 0.55), 0.3); fx.sparks.glow(c, 20, D.a.map((v) => v * 0.6), 0.25); fx.warp.shock(c, 4, 70, 0.5, 0.03); fx.burst(c, 40, 90, D.c.map((v) => v * 3), null, 1, 0.1, 0.6); this.rig.shake(0.25); this.expose(0.2); this.caption(P.def.name, P.def.en); this.hud.mech(); this.swapped = true;
  }
  caption(cn, en, cls) { this.hud.caption(cn, en, cls); } gain(kind, n) { if (n > 0) this.style.gain(kind, n); } ultStart() { this.hud.ult(true); } ultEnd() { this.hud.ult(false); }

  goto(i) { const [, a, b, y, c, d] = SPOTS[i], M = this.world.M, [x, z] = a ? M.ll(a, b) : this.bay(), [tx, tz] = a ? M.ll(c, d) : [x + SUN.x * 100, z + SUN.z * 100], P = this.player; if (this.combat.act) this.combat.end(); P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.grounded = P.dive = P.sub = P.breach = false; P.deep = P.pressT = 0; P.yaw = this.rig.yaw = Math.atan2(tx - x, tz - z); this.rig.pitch = i ? -0.04 : 0.05; this.rig.focus.set(x, y + 12.5, z); this.rig.cine = null; this.rig.cineW = 0; this.post.first = false; }
  // 东京湾里四周水面最开阔的位置
  bay() { if (this.bayP) return this.bayP; const M = this.world.M; let b = [0, 0, 0]; for (let x = -3000; x < 6000; x += 150) for (let z = -500; z < 7000; z += 150) { let r = 0; while (r < 900) { let ok = true; for (let k = 0; ok && k < 12; k++) ok = M.isWater(x + Math.cos(k * 0.5236) * r, z + Math.sin(k * 0.5236) * r); if (!ok) break; r += 60; } if (r > b[0]) b = [r, x, z]; } return (this.bayP = [b[1], b[2]]); }
  start() { this.audio.init(); this.audio.play('ui'); const b = [$('#start'), $('#resume')]; if (this.locking) return; this.locking = true; b.forEach((x) => { x.disabled = true; }); this.input.lock().then(() => { this.locking = false; b.forEach((x) => { x.disabled = false; }); this.begin(); }); }
  begin() { if (this.mode === 'play') return; const first = this.mode === 'title'; this.mode = 'play'; this.audio.pause(false); $('#title').classList.add('off'); $('#pause').classList.add('off'); this.hud.visible(true); this.input.clear(); this.input.dx = this.input.dy = 0; if (first) this.goto(0); }
  pause() { if (this.mode !== 'play') return; this.mode = 'pause'; $('#pause').classList.remove('off'); this.hud.visible(false); this.hud.x.clearRect(0, 0, 1e5, 1e5); this.audio.pause(true); }
  rebuild(quiet) { this.world.rebuild(); this.fx.clear(); this.targets.reset(); if (quiet) return; this.audio.play('rebuild'); this.caption('重建', 'CITY RESTORED'); this.flash([0.85, 0.92, 1], 0.6, 0.7); }

  resize() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.6) * this.res, k = dpr * Math.min(1, Math.sqrt(2.5e6 / (w * h * dpr * dpr))); this.renderer.setSize(Math.round(w * k), Math.round(h * k), false); this.post.setSize(w * k, h * k); this.rig.cam.aspect = w / h; this.rig.cam.updateProjectionMatrix(); this.hud?.resize(); }
  adapt(ms) { if (ms > 60) return; this.ft += (ms - this.ft) * 0.06; this.adT = (this.adT || 0) + ms; if (this.adT < 1100) return; this.adT = 0; if (this.ft > 18.4 && this.res > 0.5) { this.res = Math.max(0.5, this.res - (this.ft > 25 ? 0.16 : 0.08)); this.resize(); this.ft = 16; this.up = 0; } else if (this.ft < 12.5 && this.res < 1) { this.res = Math.min(1, this.res + 0.06); this.resize(); } else if (this.ft < 17.2 && this.res < 1 && ++this.up > 9) { this.up = 0; this.res = Math.min(1, this.res + 0.05); this.resize(); } }
  frame(t) { const ms = t - (this.lastT ?? t - 16); this.lastT = t; if (this.manual) return; if (this.mode !== 'pause') { if (ms < 250) this.adapt(ms); this.step(Math.min(ms / 1000, 0.05)); this.render(); } }

  step(rdt) {
    this.real += rdt; let sc = 1; for (let i = this.stops.length - 1; i >= 0; i--) { const s = this.stops[i]; s.d -= rdt; sc = Math.min(sc, s.s); if (s.d <= 0) this.stops.splice(i, 1); } this.scale = sc < this.scale ? sc : damp(this.scale, sc, 16, rdt); const dt = rdt * this.scale, play = this.mode === 'play', inp = play ? this.input : null, P = this.player, C = this.combat, R = this.rig; G.time.value += dt; this.smashT = Math.max(0, (this.smashT ?? 0) - rdt); this.towT = Math.max(0, (this.towT ?? 0) - rdt);
    if (play) { const [dx, dy] = this.input.look(), a = C.act, k = a?.name === 'ult' ? (a.t > 3.1 ? 0.35 : 0.6) : a?.name === 'cannon' && a.st === 'fire' ? 0.5 : 1; R.look(dx, dy, k); for (let i = 0; i < MECHS.length; i++) if (this.input.take('Digit' + (i + 1), 0.1)) this.swapMech(i); if (this.input.take('KeyH', 0.1)) this.hud.clean = !this.hud.clean; if (this.input.take('KeyT', 0.1) && a?.name !== 'ult') this.rebuild(); }
    this.swapStep(rdt); R.forward(R.dir); C.update(dt, this.swapT ? null : inp); P.update(dt, inp, R); this.city.update(dt); this.landmarks.update(dt); this.targets.update(dt); if (this.style.update(rdt)) this.audio.play('rank', null, this.style.rank);
    if (this.mode === 'title') { const a = P.yaw + Math.PI + 0.42 + 0.20 * Math.sin(this.real * 0.11), c = P.center(this.tmp), sx = Math.sin(a), cz = Math.cos(a); R.cine = { snap: true, pos: c.clone().add(new THREE.Vector3(sx * P.def.dist * 0.94, -3.6 + Math.sin(this.real * 0.17) * 1.2, cz * P.def.dist * 0.94)), look: c.clone().add(new THREE.Vector3(cz * -3.4, 1.6, sx * 3.4)), fov: 46 }; }
    this.cp ??= new THREE.Vector3(); this.cp.copy(R.cam.position); R.update(rdt, P, this.city); if (this.cp.distanceTo(R.cam.position) > 40) this.post.first = false; this.windLines(dt); G.player.value.set(P.pos.x, P.pos.y + 10, P.pos.z); this.fx.update(dt, R.cam); { const o = this.world.ocean; o.update(dt, R.cam.position, P.pos); } this.world.update(dt, R.cam.position, R.cine ? this.view() : R.dir, this.renderer, R.cam.fov < 50 ? 1.2 : 1); this.audio.update(rdt, R, P, this.style.rank, C.act?.name === 'ult');
    // 后期参数
    const u = this.post.u, F = this.fl, sp = P.vel.length(); F.t += rdt; this.hushT = Math.max(0, this.hushT - rdt); this.ex = damp(this.ex, 1, this.ex < 0.75 ? 0.9 : 1.6, rdt); u.uTime.value = this.real % 1000; u.mb.value = 0.62 * (1 - 0.92 * Math.min(1, R.trauma * 1.6)); u.expo.value = this.ex * (this.hushT > 0 ? 0.55 : 1) * (1 - C.ultK * 0.30); { const c = R.cam.position, w = Math.max(P.nearSea * smooth(90, 260, sp), P.wetK || 0); P.wetK = Math.max(0, w - rdt * 0.42); u.wet.value = damp(u.wet.value, P.wetK, 6, rdt); } this.mo = Math.max(0, (this.mo || 0) - rdt * 2.9); u.ca.value = R.trauma * 0.35 * settings.shake + smooth(230, 460, sp) * 0.06; u.punch.value = damp(u.punch.value, this.mo * this.mo * 2.6 + R.fovKick * 0.03 + smooth(230, 460, sp) * 0.35, 9, rdt); { const q = this.tmp.copy(R.cam.position).addScaledVector(SUN, 1000).project(R.cam), on = q.z < 1 ? 1 - smooth(1.0, 1.9, Math.max(Math.abs(q.x), Math.abs(q.y))) : 0; this.post.sunUv.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5); u.rays.value = on * 0.075 * (1 - u.sub.value); u.camP.value.copy(R.cam.position); u.sub.value = R.cam.position.y < -0.8 && this.city.isSea(R.cam.position.x, R.cam.position.z) ? 1 : 0; if (this.uwOn && !u.sub.value) P.wetK = 1; this.uwOn = u.sub.value > 0; this.audio.under(this.uwOn); } u.flash.value.set(F.c[0], F.c[1], F.c[2], clamp(F.a * Math.max(0, 1 - F.t / F.d) ** 1.6, 0, 1)); u.sat.value = damp(u.sat.value, this.hushT > 0 ? 0.25 : 1.14, 14, rdt); { const q = P.center(this.tmp).project(R.cam); if (q.z < 1 && !R.cine) u.center.value.set(clamp(q.x * 0.5 + 0.5, 0.2, 0.8), clamp(q.y * 0.5 + 0.5, 0.2, 0.8)); else u.center.value.set(0.5, 0.5); } if (play) this.hud.update(rdt); this.input.endFrame(rdt);
  }
  view() { return this.rig.cam.getWorldDirection(this.vd ??= new THREE.Vector3()); }
  windLines(dt) { const v = this.player.vel, s = v.length(); if (s < 150) return; const n = Math.min(4, (s - 120) / 80 * dt * 60 * 0.4), c = this.rig.cam.position; for (let i = 0; i < n; i++) { if (Math.random() > n - i) break; const k = 70 / s; this.fx.sparks.add(c.x + v.x * k * rand(1, 4) + rand(-60, 60), c.y + v.y * k * rand(1, 4) + rand(-40, 40), c.z + v.z * k * rand(1, 4) + rand(-60, 60), v.x * -0.12, v.y * -0.12, v.z * -0.12, 0.3, 0.03, 0.3, 0.01, 0, 0.5, 0.52, 0.6); } }
  render() { this.renderer.info.reset(); this.post.load = this.fx.smoke.area || 0; this.post.render(this.scene, this.fx.smoke.scene, this.fxScene, this.fx.warp.scene, this.rig.cam); this.post.endFrame(); }
}

function fatal(msg) { const f = $('#fatal'); f.classList.remove('off'); f.textContent = msg; }
(async () => {
  try { const t = document.createElement('canvas').getContext('webgl2'); if (!t || typeof DecompressionStream === 'undefined') throw new Error('unsupported'); window.__game = await new Game().load(); window.ready = true; }
  catch (e) { console.error(e); fatal(e.message === 'unsupported' ? '这个浏览器版本太旧，或没有开启 WebGL 2，游戏无法运行。请用新版 Chrome 或 Edge 打开，并确认硬件加速已开启。' : `启动失败：${e.message}`); }
})();
