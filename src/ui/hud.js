// 界面：地名、小地图、评分、武器栏、招式字幕、锁定框、首次操作提示、设置与传送。
import * as THREE from 'three';
import { RANKS, RANK_NAMES } from '../combat/style.js';
import { MECHS } from '../mech/player.js';
import { AREAS, SPOTS } from '../world/places.js';
import { RunHud } from './runhud.js';
import { SKILLS } from '../run/rules.js';
import { settings, saveSettings } from '../config.js';
import { icon } from '../touch.js';
import { TOUCH, view } from '../device.js';

const $ = (s) => document.querySelector(s), _v = new THREE.Vector3();
// 操作说明：[按键, 短说明, 鼠标停上去才显示的细节]。标题页只列最常用的，暂停页多一组
const MOVE = [['WASD', '移动'], ['空格', '上升', '松手自动悬停'], ['C', '下降', '贴着海面按住可以潜水'], ['Shift', '急闪 · 极速', '点按急闪，能躲开攻击；按住极速，持续两秒多突破音障'], ['V', '跟踪', '自动盯住敌人，甩鼠标可以挣脱；鼠标中键也行'], ['1 2 3', '换机体']], MORE = [['Tab', '换目标'], ['T', '重建城市', '只在自由飞行里'], ['H', '隐藏界面'], ['Esc', '暂停']];
const list = (L) => `<dl>${L.map(([k, t, s]) => `<div${s ? ` title="${s}"` : ''}><dt>${k}</dt><dd>${t}</dd></div>`).join('')}</dl>`, SKY = [['day', '白天'], ['dusk', '黄昏']];
const TIPS = [['左键', (n) => `按住发射「${n[0][1]}」`, (g) => g.combat.act?.name === 'bolt' && g.combat.act.t > 0.5], ['右键', (n) => `按住锁定，松开放出「${n[1][1]}」`, (g) => g.combat.act?.name === 'salvo'], ['Shift', () => '按住极速推进，可以直接撞穿大楼', (g) => g.player.boosting], ['Q', (n) => `按住蓄满再松开：「${n[2][1]}」`, (g) => g.combat.act?.name === 'wave' && g.combat.act.st !== 'charge'], ['E', (n) => `按住蓄力，松开放出「${n[3][1]}」`, (g) => g.combat.act?.name === 'cannon' && g.combat.act.st !== 'charge'], ['G', (n) => `「${n[4][1]}」，离远一点看`, (g) => g.combat.act?.name === 'meteor'], ['1 2 3', () => '换一台机体，招式完全不同', (g) => g.swapped]];

// 手机上按钮就写着招式名，提示直接用名字
if (TOUCH) TIPS.splice(0, TIPS.length, ['左手', () => '前推加速，外圈停稳后上下滑升降', (g) => g.player.boosting], [(n) => n[0][1], () => '按住连射，拖动瞄准', (g) => g.combat.act?.name === 'bolt' && g.combat.act.t > 0.5], [(n) => n[1][1], () => '按住锁定，松开放出', (g) => g.combat.act?.name === 'salvo'], [(n) => n[2][1], () => '按住蓄满再松开', (g) => g.combat.act?.name === 'wave' && g.combat.act.st !== 'charge'], [(n) => n[3][1], () => '按住蓄力，松开放出', (g) => g.combat.act?.name === 'cannon' && g.combat.act.st !== 'charge'], [(n) => n[4][1], () => '点一下就放，离远一点看', (g) => g.combat.act?.name === 'meteor']);
const CODE = ['M0', 'M2', 'KeyQ', 'KeyE', 'KeyG', 'KeyF'];

export class Hud {
  constructor(game) {
    this.g = game; this.c = $('#hud2d'); this.x = this.c.getContext('2d'); this.el = { hud: $('#hud'), rank: $('#rank'), letter: $('#rank .letter'), rname: $('#rank .rname'), rbar: $('#rank .bar i'), hits: $('#rank .hits b'), score: $('#score b'), spd: $('.spd'), alt: $('.alt'), cap: $('#caption'), tip: $('#tip'), bars: $('#bars'), place: $('#place b'), place2: $('#place span') };
    MECHS.forEach((d, i) => { const b = document.createElement('button'); b.textContent = d.name; b.title = d.line; b.style.setProperty('--c', d.ui.hot); b.onclick = () => { game.audio.init(); game.audio.play('ui'); game.swapMech(i, true); saveSettings(); if (game.mode === 'pause') { game.step(1 / 60); game.step(1 / 60); game.render(); } }; $('#mechs').append(b); });
    for (const w of document.querySelectorAll('.when')) for (const [v, n] of SKY) { const b = document.createElement('button'); b.textContent = n; b.dataset.v = v; b.onclick = () => { game.audio.init(); game.audio.play('ui'); game.setSky(v); }; w.append(b); } this.when();
    SPOTS.forEach((s, i) => { const b = document.createElement('button'); b.textContent = s[0]; b.onclick = () => { game.goto(i); game.start(); }; $('#spots').append(b); }); this.areas = AREAS.map(([n, e, a, b]) => [n, e, ...game.world.M.ll(a, b)]); this.shown = 0; this.tip = 0; this.tipT = 2; this.done = TIPS.map(() => false); this.buildOpts(); this.buildMap(); this.rh = new RunHud(game, this); for (const k of ['runStart', 'runStop', 'toast', 'foe', 'hurt', 'pick', 'pickDone', 'result']) this[k] = (...a) => this.rh[k](...a); this.resize();
  }
  when() { for (const b of document.querySelectorAll('.when button')) b.setAttribute('aria-pressed', b.dataset.v === settings.sky); }
  // 换机体后刷新武器栏、按键说明和强调色
  mech() {
    const K = this.g.combat.kit, i = this.g.player.mi, d = MECHS[i], st = document.documentElement.style; st.setProperty('--ion', d.ui.ion); this.ionC = d.ui.ion; this.hotC = d.ui.hot; [...$('#mechs').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    { const skill = K.names.map(([id, n, k], j) => { const q = SKILLS[i][id]; return [k, n, `${K.help[j][1]}。${j ? `伤害 ${q.d * 10}，${q.cd ? `冷却 ${q.cd} 秒` : '能量满时可用'}` : '普攻，不用等冷却'}`]; }); $('#keys').innerHTML = list(MOVE) + list(skill); $('#keys2').innerHTML = list(MOVE) + list(skill) + list(MORE); }
    if (TOUCH) this.refreshMechs();
    $('#arms').innerHTML = K.names.map(([id, n, k], j) => TOUCH
      ? `<div data-k="${CODE[j]}" aria-label="${n}">${icon(id)}<b>${n}</b><u></u><i></i></div>`
      : `<div data-k="${CODE[j]}"><b>${n}</b><span>${k}</span><u></u><i></i></div>`).join('');
    this.arms = [...document.querySelectorAll('#arms div')].map((e) => [e, e.querySelector('i'), e.querySelector('u')]); if (this.tipOn) { this.tipOn = false; this.tipT = 0; }
  }
  refreshMechs() {
    const g = this.g, run = g.run;
    [...$('#mechs').children].forEach((b, i) => {
      const ready = !!g.combat.kits[i], alive = !run.on || run.vit.alive(i);
      const hp = run.on ? ' ' + Math.ceil(run.vit.hp[i]) : '';
      b.textContent = MECHS[i].name + (!alive ? ' 损毁' : ready ? hp : ' 装配中');
      b.disabled = !ready || !alive || !!g.swapT;
      b.setAttribute('aria-pressed', i === g.player.mi);
    });
  }
  buildOpts() {
    const O = [['sensitivity', TOUCH ? '转动灵敏度' : '鼠标灵敏度', 0.2, 3, 0.05], ['master', '总音量', 0, 1, 0.05], ['music', '音乐', 0, 1, 0.05], ['shake', '震屏', 0, 1, 0.1], ['flash', '闪光', 0, 1, 0.1]], box = $('#opts'); for (const [k, n, a, b, s] of O) { const l = document.createElement('label'); l.innerHTML = `<span>${n}</span><input type="range" min="${a}" max="${b}" step="${s}" value="${settings[k]}"><output></output>`; const i = l.querySelector('input'), o = l.querySelector('output'), f = () => { settings[k] = +i.value; o.textContent = Math.round(settings[k] * 100) + '%'; this.g.audio.vol(); }; i.addEventListener('input', () => { f(); saveSettings(); }); f(); box.append(l); }
    const l = document.createElement('label'); l.innerHTML = `<span>上下反转</span><input type="checkbox" ${settings.invertY ? 'checked' : ''}>`; l.querySelector('input').addEventListener('change', (e) => { settings.invertY = e.target.checked; saveSettings(); }); box.append(l);
    { const l = document.createElement('label'); l.innerHTML = '<span>跟踪模式</span><input type="checkbox">'; const i = l.querySelector('input'); this.trackBox = i; i.checked = settings.track; i.addEventListener('change', () => { settings.track = i.checked; this.g.combat.trk = null; saveSettings(); }); box.append(l); }
  }
  // 预先画好整张东京小地图：水面、绿地、干道
  buildMap() {
    const { M, roads } = this.g.world, S = 0.09, W = Math.round(2 * M.X * S), H = Math.round(2 * M.Z * S), c = this.map = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H); for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) { const X = i / S - M.X, Zz = j / S - M.Z, w = M.water(X, Zz) > 0.5, g = M.green(X, Zz) > 0.5; im.data[o] = w ? 38 : g ? 44 : 26; im.data[o + 1] = w ? 66 : g ? 62 : 30; im.data[o + 2] = w ? 98 : g ? 46 : 38; im.data[o + 3] = 235; } x.putImageData(im, 0, 0); x.lineCap = 'round';
    for (const [L, w, col, f] of [[roads.flat, 1, 'rgba(214,212,205,.55)', (r) => r.w >= 3], [roads.high, 1.6, 'rgba(255,179,107,.8)', () => true]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (const r of L) { if (!f(r)) continue; for (let i = 0; i < r.l.length; i += 2) { const X = (r.l[i] + M.X) * S, Y = (r.l[i + 1] + M.Z) * S; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } } x.stroke(); } this.ms = S;
  }
  resize() { const d = Math.min(1.5, devicePixelRatio || 1); this.c.width = view.w * d; this.c.height = view.h * d; this.z = TOUCH ? Math.max(0.6, Math.min(1, view.h / 540)) : 1; this.d = d * this.z; if (TOUCH) { document.documentElement.style.setProperty('--k', Math.max(0.89, Math.min(1.18, view.h / 360, view.w / 760)).toFixed(3)); this.sl = $('#place').offsetLeft - 74; } } // z：手机屏幕小，画布上的字和标记整体缩小
  caption(cn, en, cls = '') { const c = this.el.cap; c.className = cls; c.querySelector('.cn').textContent = cn; c.querySelector('.en').textContent = en; void c.offsetWidth; c.classList.add('show'); }
  visible(v) { if (!v) this.g.touch?.reset(); this.el.hud.classList.toggle('off', !v); } ult(v) { this.el.hud.classList.toggle('ult', v); this.el.bars.classList.toggle('on', v); }

  update(dt) {
    const g = this.g, s = g.style, E = this.el, p = g.player, C = g.combat; if (s.rank !== this.r) { const up = s.rank > (this.r ?? 0); this.r = s.rank; E.letter.textContent = RANKS[s.rank]; E.rname.textContent = RANK_NAMES[s.rank]; E.rank.dataset.r = s.rank; if (up) { E.rank.classList.remove('pop'); void E.rank.offsetWidth; E.rank.classList.add('pop'); } }
    E.rbar.style.transform = `scaleX(${s.progress.toFixed(3)})`; this.shown += (s.score - this.shown) * Math.min(1, dt * 10); const sc = Math.round(this.shown); if (sc !== this.sc) { this.sc = sc; E.score.textContent = sc.toLocaleString('zh-CN'); } if (s.hits !== this.h) { this.h = s.hits; E.hits.textContent = s.hits; } const sp = Math.round(p.vel.length() * 3.6), al = p.sub ? Math.round(-p.pos.y - 6) : Math.max(0, Math.round(p.pos.y)); if (!!p.sub !== this.wasSub) { this.wasSub = !!p.sub; E.alt.nextElementSibling.textContent = this.wasSub ? '深度 米' : '高度 米'; } if (sp !== this.sp) E.spd.textContent = this.sp = sp; if (al !== this.al) E.alt.textContent = this.al = al;
    C.kit.names.forEach(([k], i) => { const [d, b, u] = this.arms[i], cd = C.cd[k] || 0, max = C.coolOf(k), v = k === 'ult' ? s.energy / 100 : k === 'cannon' && C.act?.name === 'cannon' && C.act.st === 'charge' ? C.ch : k === 'wave' && C.act?.name === 'wave' && C.act.st === 'charge' ? C.ch : max ? 1 - cd / max : 1; { const locking = TOUCH && k === 'missile' && C.locking;
      const charging = TOUCH && C.act?.name === k && C.act.st === 'charge';
      const q = locking ? '×' + C.locks.length : cd > 0.05 && (max > 3 || TOUCH && max > 0.5) ? (cd > 9.95 ? Math.ceil(cd) : cd.toFixed(1)) : ''; if (q !== d.q) { d.q = q; u.textContent = q; } if (C.pop[k]) { C.pop[k] = 0; d.classList.remove('ready'); void d.offsetWidth; d.classList.add('ready'); } if (C.deny[k]) { C.deny[k] = 0; d.classList.remove('deny'); void d.offsetWidth; d.classList.add('deny'); }
      if (TOUCH) {
        const arc = Math.round(360 * (locking ? C.locks.length / 60 : v));
        if (d.arc !== arc) { d.arc = arc; b.style.setProperty('--arc', arc + 'deg'); }
        d.classList.toggle('charging', charging || locking);
        d.classList.toggle('full', !!charging && v >= 1);
        d.classList.toggle('count', q !== '');
      } else b.style.transform = `scaleX(${v.toFixed(3)})`; }
       d.classList.toggle('wait', v < 0.99 && k !== 'ult' && cd > 0); d.classList.toggle('hot', k === 'ult' && v >= 1); });
    if ((this.pt = (this.pt || 0) - dt) < 0) { this.pt = 0.4; let b = null, bd = 1e9; for (const a of this.areas) { const d = Math.hypot(a[2] - p.pos.x, a[3] - p.pos.z); if (d < bd) { bd = d; b = a; } } const bay = bd >= 1500 && (p.overSea || p.sub), n = bd < 1500 ? b[0] : bay ? '东京湾' : '东京', e = bd < 1500 ? b[1] : bay ? 'Tokyo Bay' : 'Tokyo'; if (n !== this.pn) { this.pn = n; E.place.textContent = n; E.place2.textContent = e; } }
    if (TOUCH) {
      $('#next').hidden = !settings.track || !C.trk;
      E.hud.classList.toggle('unscored', sc === 0);
    }
    this.rh.update(dt); this.draw(dt);
    if (!TOUCH || !g.run.on) this.tips(dt);
    else E.tip.classList.remove('show');
    const busy = g.run.on || C.act || C.locking || C.kit.busy || s.idle < 2.5 || Object.values(C.cd).some((v) => v > 0); this.calm = busy ? 0 : (this.calm || 0) + dt; E.hud.classList.toggle('calm', this.calm > 3); E.hud.classList.toggle('clean', !!this.clean);
  }
  tips(dt) {
    if (TOUCH && this.tipOn && this.tipT < -3.2) this.done[this.tip] = true;
    TIPS.forEach((q, i) => { if (!this.done[i] && q[2](this.g)) this.done[i] = true; }); if (!this.tipOn) while (this.tip < TIPS.length && this.done[this.tip]) this.tip++; if (this.tip >= TIPS.length) { this.el.tip.classList.remove('show'); return; } const [k, t] = TIPS[this.tip]; this.tipT -= dt; if (this.tipT <= 0 && !this.tipOn) { this.tipOn = true; this.el.tip.innerHTML = `<kbd>${typeof k === 'string' ? k : k(this.g.combat.kit.names)}</kbd>${t(this.g.combat.kit.names)}`; this.el.tip.classList.add('show'); } if (this.done[this.tip]) { this.tip++; this.tipOn = false; this.tipT = 2.4; this.el.tip.classList.remove('show'); } }
  draw(dt) {
    if (settings.track !== this.tk) { this.tk = settings.track; $('#track').classList.toggle('on', this.tk); $('#track b').textContent = TOUCH ? (this.tk ? '自动跟踪' : '手动瞄准') : this.tk ? '跟踪：开' : '跟踪：关'; this.trackBox.checked = this.tk; saveSettings(); }
    const x = this.x, d = this.d, W = this.c.width, H = this.c.height, g = this.g, C = g.combat, cam = g.rig.cam, pl = g.player; x.clearRect(0, 0, W, H); if (this.clean) return; if (g.rig.cine) { this.rh.ultSum(x, W, H, d); return; } x.save(); x.scale(d, d); const w = W / d, h = H / d, cx = w / 2, cy = h / 2; this.t = (this.t || 0) + dt; const pr = (p) => { _v.copy(p).project(cam); return _v.z < 1 && _v.z > -1 ? [(_v.x * 0.5 + 0.5) * w, (-_v.y * 0.5 + 0.5) * h] : null; };
    // 准星
    x.lineCap = 'butt'; const gap = 8 + Math.min(1, pl.vel.length() / 460) * 8 + (C.act?.name === 'bolt' ? 4 : 0), hot = C.locking || (C.aimT && !C.trk), ch = (C.act?.name === 'cannon' || C.act?.name === 'wave') && C.act.st === 'charge' ? C.ch : 0; for (const [c, lw] of [['rgba(8,11,18,.6)', 3.4], [hot ? this.hotC : '#f3efe8', 1.4]]) { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(cx + a * gap, cy + b * gap); x.lineTo(cx + a * (gap + 10), cy + b * (gap + 10)); } x.moveTo(cx + 1.2, cy); x.arc(cx, cy, 1.2, 0, 7); x.stroke(); }
    if (ch > 0) { const r = 46 - ch * 14; x.lineWidth = 2.5; x.strokeStyle = 'rgba(8,11,18,.5)'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.strokeStyle = ch >= 1 ? '#ffb36b' : this.ionC; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + ch * Math.PI * 2); x.stroke(); }
    if (C.aimDist < 3100) { x.font = '600 13px "DIN Alternate","PingFang SC",sans-serif'; x.fillStyle = 'rgba(243,239,232,.9)'; x.textAlign = 'left'; x.shadowColor = 'rgba(6,9,16,.9)'; x.shadowBlur = 5; x.fillText(`${Math.round(C.aimDist)} 米`, cx + 32, cy + 26); x.shadowBlur = 0; }
    if (C.locking) { x.strokeStyle = 'rgba(255,138,92,.7)'; x.lineWidth = 1; x.strokeRect(cx - h * 0.42, cy - h * 0.27, h * 0.84, h * 0.54); x.font = '700 18px "DIN Alternate","PingFang SC",sans-serif'; x.fillStyle = '#ff8a5c'; x.textAlign = 'center'; x.fillText(`锁定 ${C.locks.length}`, cx, cy + h * 0.27 + 24); }
    for (const l of C.locks) { const p = pr(l.t ? l.t.p : l.q); l.age = (l.age || 0) + dt; if (!p) continue; const k = Math.max(0, 1 - l.age * 6), r = 8 + k * 26; x.strokeStyle = k > 0 ? '#f3efe8' : '#ff7a4d'; x.lineWidth = 1.5; x.strokeRect(p[0] - r, p[1] - r, r * 2, r * 2); }
    if (!C.locking) for (const t of g.targets.list) { if (!t.on || t.fall >= 0 || t.own) continue; const ds = t.p.distanceTo(cam.position); if (ds > (t.kind === 'ship' ? 1900 : 1000)) continue; const p = pr(t.p); if (!p) continue; const R = t.kind === 'ship' ? 95 : 6, r = Math.max(7, R * h * 0.55 / ds), q = Math.min(12, r * 0.4), c = t === C.aimT; x.strokeStyle = c ? '#ff8a5c' : 'rgba(243,239,232,.62)'; x.lineWidth = c ? 2 : 1.2; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(p[0] + a * r, p[1] + b * (r - q)); x.lineTo(p[0] + a * r, p[1] + b * r); x.lineTo(p[0] + a * (r - q), p[1] + b * r); } x.stroke(); if (t.kind === 'ship' && t.hp < t.max) { x.fillStyle = 'rgba(8,11,18,.6)'; x.fillRect(p[0] - r, p[1] + r + 6, r * 2, 3); x.fillStyle = '#ff8a5c'; x.fillRect(p[0] - r, p[1] + r + 6, r * 2 * Math.max(0, t.hp / t.max), 3); } }
    this.rh.draw(x, w, h, pr, dt); this.mini(x, h); x.restore();
  }
  mini(x, h) { // 朝向始终向上的圆形小地图
    const g = this.g, p = g.player.pos, M = g.world.M, R = TOUCH ? 31 / this.z : 84, cx = TOUCH ? this.sl / this.z + R : 40 + R, cy = TOUCH ? 12 / this.z + R : h - 34 - R, z = 1 / this.ms / 11, yaw = g.rig.yaw; x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip(); x.fillStyle = '#26425f'; x.fillRect(cx - R, cy - R, R * 2, R * 2); x.translate(cx, cy); x.rotate(yaw - Math.PI); x.scale(z, z); x.drawImage(this.map, -(p.x + M.X) * this.ms, -(p.z + M.Z) * this.ms); const k = this.ms; for (const t of g.targets.list) { if (!t.on || t.own) continue; x.fillStyle = '#ff7a4d'; const s = (t.kind === 'ship' ? 7 : 3) / z; x.fillRect((t.p.x - p.x) * k - s / 2, (t.p.z - p.z) * k - s / 2, s, s); } this.rh.mini(x, k, z, p); x.restore();
    x.strokeStyle = 'rgba(243,239,232,.55)'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke(); x.fillStyle = '#ffb36b'; x.beginPath(); x.moveTo(cx, cy - 8); x.lineTo(cx + 5.5, cy + 6); x.lineTo(cx, cy + 3); x.lineTo(cx - 5.5, cy + 6); x.fill(); const a = -Math.PI / 2 + yaw - Math.PI; x.font = '700 13px "PingFang SC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f3efe8'; x.fillText('北', cx + Math.cos(a) * (R - 11), cy + Math.sin(a) * (R - 11)); x.textBaseline = 'alphabetic';
  }
}
