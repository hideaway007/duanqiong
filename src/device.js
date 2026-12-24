// 设备：是不是手机平板、屏幕怎么拿。手机竖着拿时整个页面横过来画（旋转写在 style.css 里），所以宽高和触点都从这里取。
const web = typeof window !== 'undefined' && typeof matchMedia !== 'undefined';
const tall = web && matchMedia('(orientation: portrait)');
// Pages 的 mobile.html 允许用电脑鼠标体验同一套触屏操作。
export const TOUCH = web && (document.documentElement.hasAttribute('data-mobile') || matchMedia('(pointer: coarse)').matches);
export const view = {
  get side() { return TOUCH && tall.matches; },
  get w() { return this.side ? innerHeight : innerWidth; },
  get h() { return this.side ? innerWidth : innerHeight; },
  at(e) { return this.side ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]; },
};
// 手机画质档：贴图小一号，后期少几步。模型、弹幕和玩法都不变
export const LITE = TOUCH;
// 手机跑不动时逐级再减：1 远楼更早简化、阴影少更新、关光柱；2 再关动态模糊、热浪和拉丝。由 main.js 的 adapt() 调
export const load = { tier: 0 };
// 开局时进全屏并锁成横屏；浏览器不支持就算了，竖屏时页面自己会横过来
export function fullscreen() { if (!TOUCH || document.fullscreenElement) return; try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* 应用内网页常常不给全屏 */ } }
