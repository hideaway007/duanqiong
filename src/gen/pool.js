// 几个后台线程分头干载入时的重活：噪声、解地图、解玄扇排在最前（后面的步骤都等它们），再是现算的模型，先算最费时的。
// 浏览器不让开线程时退回主线程，慢一点但照样能玩
import tokyo from '../data/tokyo.bin';
import xuan from '../data/xuan.bin';
import { spawn, localWork } from './spawn.js';
import { settings } from '../config.js';
import { LITE, TOUCH } from '../device.js';
const bytes = (key, url) => {
  const boot = typeof window !== 'undefined' && window.dqBoot;
  return async () => new Uint8Array(await (await (boot ? boot.take(key) : fetch(url))).arrayBuffer());
};
const JOBS = [['noise', 'noise'], ['map', 'tokyo', bytes('tokyo', tokyo)], ['skin', 'xuan', bytes('xuan', xuan)], ['beast', 'abyss'], ['mech', 'liu'], ['mech', 'bai'], ['beast', 'crown'], ['beast', 'saw'], ['beast', 'horn'], ['beast', 'nest']];
export const BEASTS = JOBS.filter(([kind]) => kind === 'beast').map(([, id]) => id);
let started = null;
export const cacheHits = [];
export const cacheVersion = TOUCH ? window.dqBoot?.revision : null;
export function models() {
  if (started) return started; const out = {}, done = {}; for (const [, id] of JOBS) out[id] = new Promise((ok, no) => { done[id] = { ok, no }; }); const rev = cacheVersion, Q = JOBS.map(([kind, id, load]) => ({ kind, id, load, lo: LITE, rev }));
  if (TOUCH) {
    const first = ['xuan', 'liu', 'bai'][settings.mech | 0] || 'xuan';
    const order = ['tokyo', 'noise', first, 'abyss', 'crown', 'horn', 'saw', 'nest', 'xuan', 'liu', 'bai'];
    Q.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }
  // 每个任务只交给一个线程。Worker 不可用时保留原始字节，退回本地计算。
  async function consume() {
    let w;
    try { w = await spawn(); } catch { /* 主线程回退 */ }
    while (Q.length) {
      const q = Q.shift();
      try {
        if (q.load) q.data = await q.load();
        let result;
        if (w) {
          try {
            const msg = await new Promise((resolve, reject) => {
              w.onmessage = ({ data }) => data.err ? reject(Error(data.err)) : resolve(data);
              w.onerror = (e) => { e.preventDefault(); reject(Error(e.message)); };
              w.onmessageerror = reject;
              w.postMessage({ kind: q.kind, id: q.id, data: q.data, lo: q.lo, rev });
            });
            result = msg.r;
            if (msg.hit) cacheHits.push(q.id);
          } catch { w.terminate(); w = null; }
        }
        if (!w) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          result = await localWork(q);
          if (q.hit) cacheHits.push(q.id);
        }
        done[q.id].ok(result);
      } catch (e) { done[q.id].no(e); }
    }
    w?.terminate();
  }
  const N = Math.max(2, Math.min(LITE ? 4 : JOBS.length, (navigator.hardwareConcurrency || 4) - 1));
  for (let i = 0; i < N; i++) consume();
  return (started = out);
}
