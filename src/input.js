// 键鼠输入。pressed() 只在按下当帧为真；按键缓冲让连招不吃指令。
import { settings } from './config.js';
import { TOUCH, fullscreen } from './device.js';

export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.hit = new Map(); this.up = new Set(); this.dx = this.dy = 0; this.locked = false; this.t = 0; this.fake = false; this.stick = null; // stick：触屏摇杆，往右、往下为正
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (this.fake && e.code === 'Escape') { this.onEsc?.(); return; }
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'KeyF', 'KeyQ'].includes(e.code) || e.altKey) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', (e) => this.release(e.code));
    if (!TOUCH) addEventListener('mousedown', (e) => { if (this.active) this.press('M' + e.button); });
    addEventListener('mouseup', (e) => this.release('M' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.active && !TOUCH) { this.dx += Math.max(-180, Math.min(180, e.movementX)); this.dy += Math.max(-180, Math.min(180, e.movementY)); } });
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) this.clear(); this.onLock?.(this.locked); });
  }
  get active() { return this.locked || this.fake; }
  press(c) { this.down.add(c); this.hit.set(c, this.t); }
  release(c) { if (this.down.delete(c)) this.up.add(c); }
  clear() { for (const c of this.down) this.up.add(c); this.down.clear(); this.hit.clear(); this.stick = null; }
  // 刚按过 Esc 时浏览器会短暂拒绝再次锁定，所以自动重试；始终失败则退回不锁定的模式
  async lock() {
    if (TOUCH) { this.fake = true; fullscreen(); return false; }
    for (let i = 0; i < 5; i++) {
      for (const o of [{ unadjustedMovement: true }, undefined]) { try { await this.el.requestPointerLock(o); await new Promise((r) => setTimeout(r, 60)); if (document.pointerLockElement === this.el) { this.locked = true; this.fake = false; return true; } } catch { /* 换下一种方式 */ } }
      await new Promise((r) => setTimeout(r, 380));
    }
    this.fake = true; return false;
  }
  held(c) { return this.down.has(c); }
  // 取走一次按下事件；window 秒内的按下都算数
  take(c, window = 0.02) { const t = this.hit.get(c); if (t === undefined || this.t - t > window) return false; this.hit.delete(c); return true; }
  released(c) { return this.up.has(c); }
  look() { const k = 0.0021 * settings.sensitivity, r = [this.dx * k, this.dy * k * (settings.invertY ? -1 : 1)]; this.dx = this.dy = 0; return r; }
  endFrame(dt) { this.t += dt; this.up.clear(); for (const [c, t] of this.hit) if (this.t - t > 0.7) this.hit.delete(c); }
}
