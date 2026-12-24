// 触点在按下时确定用途，滑过别的按钮时不抢手指。竖屏锁定时统一在横屏坐标系处理。
import { view } from './device.js';

const $ = (s) => document.querySelector(s);
const paths = {
  bolt: 'M4 20l5-7 2 2-7 5Zm5-10 6-6 6-1-1 6-6 6zM2 13l4-4m5 13 4-4',
  missile: 'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M12 6l6 6-6 6-6-6zM12 11v2',
  wave: 'M2 18c7 2 13-3 14-13m-9 16c9 0 15-8 13-18M4 14l6-5-1 4',
  cannon: 'M3 21l9-13 4 4zM17 2v4m5 1-4 2m3 5-3-1M7 4l4 1M2 11l5-1',
  meteor: 'M4 12 15 2m-4 9L21 3m-8 12 9-7M8 9l7 7-3 5H5l-3-6z',
  ult: 'M12 2l3 7 7-2-4 10-6 5-6-5L2 7l7 2zM12 10l3 4-3 4-3-4z',
  dash: 'M2 7h7l3 5-8 6m8-13h5l5 7-10 7h-2l6-7z',
  up: 'M4 12l8-6 8 6M5 18l7-5 7 5',
  down: 'M4 12l8 6 8-6M5 6l7 5 7-5',
  next: 'M5 8a8 8 0 0 1 14 0l2 3m0-6v6h-6m4 5a8 8 0 0 1-14 0l-2-3m0 6v-6h6',
};
export const icon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const aimKeys = new Set(['M0', 'M2', 'KeyQ', 'KeyE']);
const altitude = (key, arrow, text) => `
  <div class="pitch" data-k="${key}" aria-label="${text === '升' ? '上升' : '下降'}">
    <svg class="wedge" viewBox="0 0 74 78" aria-hidden="true">
      <path d="M26 3H66Q72 3 72 9A104 104 0 0 1 41 74Q37 78 33 74L6 46Q1 41 6 36A54 54 0 0 0 21 8Q22 3 26 3Z" />
    </svg>
    <span>${icon(arrow)}${text}</span>
  </div>`;
function center(el) {
  const r = el.getBoundingClientRect();
  return view.at({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
}

export class Touch {
  constructor(game) {
    this.g = game; this.I = game.input; this.F = new Map(); this.n = new Map(); this.late = new Set();
    $('#hud').insertAdjacentHTML('beforeend', `
      <div id="stick">${icon('up')}<i></i>
        <div class="rim">${altitude('Space','up','升')}${altitude('KeyC','down','降')}</div>
      </div>
      <div id="tb"><div data-k="TouchDash" aria-label="急闪">${icon('dash')}急闪</div></div>
      <div id="next" data-k="Tab" aria-label="切换目标">${icon('next')}换目标</div>
      <div id="halt" data-a="halt" aria-label="暂停"><i></i><i></i></div>`);
    $('#track').hidden = true;
    this.stick = $('#stick'); this.knob = $('#stick i'); this.dash = $('[data-k="TouchDash"]');
    this.up = $('[data-k="Space"]'); this.downKey = $('[data-k="KeyC"]');
    $('#title .go').insertAdjacentHTML('afterend', '<p class="pilot">左杆前推加速，滑入外圈升降　·　右手滑动瞄准，按住连射</p>');
    const b = document.createElement('button'); b.id = 'fix'; b.className = 'ghost'; b.textContent = '重建城市';
    b.onclick = () => { game.rebuild(); game.start(); }; $('#pause .go').append(b);
    const on = (t, f) => addEventListener(t, f, { passive: false });
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(t, (e) => this.lift(e.pointerId));
    on('blur', () => this.reset()); on('resize', () => this.reset());
    on('touchmove', (e) => { if (game.mode === 'play' && e.cancelable) e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) game.pause(); });
  }
  hold(k) {
    const n = this.n.get(k) || 0; this.n.set(k, n + 1);
    if (!n) { this.late.delete(k); this.I.press(k); }
  }
  drop(k) {
    const n = this.n.get(k) - 1;
    if (n) this.n.set(k, n);
    else { this.n.delete(k); this.late.add(k); }
  }
  // 快点蓄力键也让战斗逻辑至少看到一帧按下。
  after() {
    for (const k of this.late) this.I.release(k);
    this.late.clear();
    this.dash.classList.toggle('cool', this.g.run.on && this.g.run.dashCd > 0);
  }
  reset() {
    for (const id of this.F.keys()) this.lift(id);
    this.after(); this.I.dx = this.I.dy = 0;
  }
  key(f, el) {
    if (f.el === el) return;
    if (f.k) {
      this.drop(f.k);
      if (!this.n.has(f.k)) f.el.classList.remove('down');
    }
    f.el = el; f.k = el?.dataset.k;
    if (f.k) { this.hold(f.k); el.classList.add('down'); }
  }
  down(e) {
    if (this.g.mode !== 'play') return;
    const el = e.target.closest?.('[data-k],[data-a]'), [x, y] = view.at(e);
    e.preventDefault();
    if (el?.dataset.a) { this.I.onEsc(); return; }
    // 换机时技能按钮会重建，捕获放在不随换机移除的节点上。
    try { document.body.setPointerCapture(e.pointerId); } catch { /* 旧版浏览器仍由 window 接收 */ }
    const f = { x, y }; this.F.set(e.pointerId, f);
    if (el) {
      this.key(f, el);
      if (el === this.up || el === this.downKey) f.mid = (center(this.up)[1] + center(this.downKey)[1]) / 2;
      f.aim = aimKeys.has(f.k);
      if (f.aim) this.g.combat.skT = 0;
      return;
    }
    if (x >= view.w * 0.42) { f.aim = true; return; }
    if ([...this.F.values()].some((q) => q.stick)) return;
    f.stick = true;
    const s = this.stick, [cx, cy] = center(s), r = f.r = s.offsetWidth / 2;
    f.bx = Math.max(r, Math.min(x, view.w * 0.42 - r));
    f.by = Math.min(view.h - r * 1.56, Math.max(r * 1.56, y));
    s.style.transform = `translate(${f.bx - cx}px, ${f.by - cy}px)`;
    s.classList.add('on'); this.steer(f, x, y);
  }
  move(e) {
    const f = this.F.get(e.pointerId); if (!f || this.g.mode !== 'play') return;
    const [x, y] = view.at(e);
    if (f.stick) this.steer(f, x, y);
    else if (f.mid !== undefined) this.key(f, y < f.mid - 4 ? this.up : y > f.mid + 4 ? this.downKey : null);
    else if (f.aim) {
      this.I.dx += (x - f.x) * 2.6; this.I.dy += (y - f.y) * 2.6;
    }
    f.x = x; f.y = y;
  }
  steer(f, x, y) {
    const dx = x - f.bx, dy = y - f.by, l = Math.hypot(dx, dy), r = f.r;
    // 进入右侧弧区后沿用原方向和加速，回到内圈再接管方向。正右留出平移通道。
    // 只在拖动中进入，避免靠屏幕边沿落指时因圆心受限而误触。
    if (f.rim && (l < r * 0.99 || dx < Math.abs(dy) * 0.68)) {
      this.key(f, null);
      f.rim = false;
    }
    if (!f.rim && (x !== f.x || y !== f.y) && l >= 1.21 * r && l <= 2.15 * r &&
        dx > Math.abs(dy) && Math.abs(dy) > 0.25 * r) {
      f.rim = true;
    }
    if (f.rim) {
      this.key(f, dy < -0.15 * r ? this.up : dy > 0.15 * r ? this.downKey : null);
      return;
    }
    const m = l ? Math.min(1, Math.max(0, (l / r - 0.11) / 0.65)) / l : 0;
    const c = l > r ? r / l : 1, fast = -dy > Math.abs(dx) * 0.68 && l > r * (f.fast ? 0.62 : 0.82);
    this.I.stick = { x: dx * m, y: dy * m };
    this.knob.style.transform = `translate(${dx * c}px, ${dy * c}px)`;
    if (fast !== !!f.fast) {
      f.fast = fast; this.stick.classList.toggle('fast', fast);
      if (fast) this.hold('ShiftLeft'); else this.drop('ShiftLeft');
    }
  }
  lift(id) {
    const f = this.F.get(id); if (!f) return;
    this.F.delete(id); this.key(f, null);
    if (f.stick) {
      if (f.fast) this.drop('ShiftLeft');
      this.I.stick = null; this.stick.style.transform = this.knob.style.transform = '';
      this.stick.classList.remove('on', 'fast');
    }
  }
}
