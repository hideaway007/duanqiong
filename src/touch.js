// 手机触屏：左边是摇杆，空白处拖动转视角，招式按钮按住蓄力时也能拖动瞄准。
// 只把手指翻译成和键鼠一样的输入，战斗和飞行的代码不用区分。
import { view } from './device.js';
import { MECHS } from './mech/player.js';

const $ = (s) => document.querySelector(s), R = 52, LOOK = 2.6; // 摇杆半径；手指移动一像素相当于鼠标移动几个单位
const FAST = 1.7, SLOW = 1.35; // 摇杆往前推过几倍半径进入极速、退回多少才松开
export class Touch {
  constructor(game) {
    this.g = game; this.I = game.input; this.F = new Map(); this.n = new Map(); this.late = [];
    $('#hud').insertAdjacentHTML('beforeend', `<div id="stick"><i></i></div><div id="tb"><div data-k="ShiftLeft">急闪</div><div data-k="Space">升</div><div data-k="KeyC">降</div></div><div id="chips">${MECHS.map((d, i) => `<div data-k="Digit${i + 1}">${d.name}</div>`).join('')}</div><div id="next" data-k="Tab">换目标</div><div id="halt" data-a="halt" aria-label="暂停"><i></i><i></i></div>`);
    $('#track').dataset.k = 'KeyV'; this.stick = $('#stick'); this.knob = $('#stick i');
    { const b = document.createElement('button'); b.id = 'fix'; b.className = 'ghost'; b.textContent = '重建城市'; b.onclick = () => { game.rebuild(); game.start(); }; $('#pause .go').append(b); }
    const on = (t, f) => addEventListener(t, f, { passive: false }); on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.lift(e)); on('pointercancel', (e) => this.lift(e));
    on('touchmove', (e) => { if (game.mode === 'play' && e.cancelable) e.preventDefault(); }); // 不让网页跟着手指滚动或回退
    document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); }); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) game.pause(); });
  }
  hold(k) { const n = this.n.get(k) || 0; this.n.set(k, n + 1); if (!n) { this.late = this.late.filter((q) => q !== k); this.I.press(k); } }
  drop(k) { const n = (this.n.get(k) || 1) - 1; this.n.set(k, n); if (!n) this.late.push(k); }
  // 点得再快也至少按住一帧，不然蓄力类的招式会没反应
  after() { for (const k of this.late) this.I.release(k); this.late.length = 0; }
  down(e) {
    if (this.g.mode !== 'play') return; const el = e.target.closest?.('[data-k],[data-a]'), [x, y] = view.at(e), k = el?.dataset.k; try { e.target.releasePointerCapture(e.pointerId); } catch { /* 没有捕获 */ } e.preventDefault();
    if (el?.dataset.a) { this.I.onEsc(); return; }
    const f = { x, y, k, el, stick: !el && x < view.w * 0.42 && ![...this.F.values()].some((q) => q.stick) }; this.F.set(e.pointerId, f); if (k) { this.hold(k); el.classList.add('down'); return; } if (!f.stick) return;
    const s = this.stick, cx = s.offsetLeft + R, cy = s.offsetTop + R; f.bx = Math.max(R * 0.8, x); f.by = Math.min(view.h - R * 0.8, y); s.style.transform = `translate(${f.bx - cx}px, ${f.by - cy}px)`; s.classList.add('on'); this.steer(f, x, y);
  }
  move(e) { const f = this.F.get(e.pointerId); if (!f || this.g.mode !== 'play') return; const [x, y] = view.at(e); if (f.stick) this.steer(f, x, y); else { this.I.dx += (x - f.x) * LOOK; this.I.dy += (y - f.y) * LOOK; } f.x = x; f.y = y; }
  steer(f, x, y) {
    const dx = x - f.bx, dy = y - f.by, l = Math.hypot(dx, dy), m = l > 1 ? Math.min(1, Math.max(0, (l / R - 0.12) / 0.7)) / l : 0, c = l > R ? R / l : 1, fast = -dy > Math.abs(dx) * 0.6 && l > R * (f.fast ? SLOW : FAST); this.I.stick = { x: dx * m, y: dy * m }; this.knob.style.transform = `translate(${dx * c}px, ${dy * c}px)`;
    if (fast !== !!f.fast) { f.fast = fast; this.stick.classList.toggle('fast', fast); if (fast) this.hold('ShiftLeft'); else this.drop('ShiftLeft'); }
  }
  lift(e) {
    const f = this.F.get(e.pointerId); if (!f) return; this.F.delete(e.pointerId); if (f.k) { this.drop(f.k); f.el.classList.remove('down'); }
    if (f.stick) { if (f.fast) this.drop('ShiftLeft'); this.I.stick = null; this.stick.style.transform = this.knob.style.transform = ''; this.stick.classList.remove('on', 'fast'); }
  }
}
