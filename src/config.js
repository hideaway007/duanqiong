// 全局可调参数（飞行手感、上限、设置）。长度单位：米；速度：米/秒。
import { LITE } from './device.js';
export const MIRROR = 2400;      // 真实地图四周用镜像延伸的宽度
export const EDGE = 1500;        // 玩家可以飞出真实地图边缘的距离
export const CEILING = 1500;
export const SEA_Y = 0;

export const FLY = {
  walk: 40, walkAccel: 150,
  air: 78, airAccel: 150,
  rise: 62, sink: 78,
  boost: 235, boostAccel: 520,
  sonic: 460, sonicAfter: 2.4, sonicAccel: 130,
  dash: 390, dashTime: 0.17,
  jump: 46, gravity: 74,
  radius: 4.2, height: 18,
};

export const LIMITS = { cells: 90000, slots: 1024, groups: 256, debris: 3200, smoke: 2600, sparks: 9000, trails: 110, missiles: 80 };
if (LITE) Object.assign(LIMITS, { debris: 1800, smoke: 1500, sparks: 5000 });

export const settings = { sensitivity: 1, invertY: false, shake: 1, flash: 1, master: 0.8, music: 0.6, quality: 'auto', mech: 0, track: true, sky: 'dusk' };

export function loadSettings() {
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) Object.assign(settings, { shake: 0.3, flash: 0.2 });
  try { Object.assign(settings, JSON.parse(localStorage.getItem('duanqiong2') || '{}')); } catch { /* 隐私模式下没有存储，用默认值 */ }
}
export function saveSettings() {
  try { localStorage.setItem('duanqiong2', JSON.stringify(settings)); } catch { /* 同上 */ }
}
