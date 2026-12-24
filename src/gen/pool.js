// 几个后台线程分头干载入时的重活：噪声、解地图、解玄扇排在最前（后面的步骤都等它们），再是现算的模型，先算最费时的。
// 浏览器不让开线程时退回主线程，慢一点但照样能玩
import tokyo from '../data/tokyo.bin';
import xuan from '../data/xuan.bin';
import { work } from './worker.js';
import { spawn } from './spawn.js';
import { LITE } from '../device.js';
const bytes = (key, url) => async () => new Uint8Array(await (await (window.dqBoot?.take(key) ?? fetch(url))).arrayBuffer());
const JOBS = [['noise', 'noise'], ['map', 'tokyo', bytes('tokyo', tokyo)], ['skin', 'xuan', bytes('xuan', xuan)], ['beast', 'abyss'], ['mech', 'liu'], ['mech', 'bai'], ['beast', 'crown'], ['beast', 'saw'], ['beast', 'horn'], ['beast', 'nest']];
let started = null;
export function models() {
  if (started) return started; const out = {}, done = {}; for (const [, id] of JOBS) out[id] = new Promise((ok, no) => { done[id] = { ok, no }; }); const Q = JOBS.map(([kind, id, load]) => ({ kind, id, load, lo: LITE }));
  // data 留一份在手里：线程出错时主线程还能自己算；下载失败则直接报给等它的人
  const ready = async (q) => { try { if (q.load && !q.data) q.data = await q.load(); return true; } catch (e) { done[q.id].no(e); return false; } };
  const local = async () => { for (const q of Q.splice(0)) { await new Promise((r) => setTimeout(r)); if (await ready(q)) try { done[q.id].ok(await work(q)); } catch (e) { done[q.id].no(e); } } };
  const N = Math.max(2, Math.min(LITE ? 4 : JOBS.length, (navigator.hardwareConcurrency || 4) - 1)); for (let i = 0; i < N; i++) {
    let w, cur = null; try { w = spawn(); } catch { local(); break; }
    const fail = (e) => { console.error('后台线程出错，改在主线程重算', e); if (cur) Q.unshift(cur); cur = null; w.terminate(); local(); }, next = async () => { cur = Q.shift(); while (cur && !await ready(cur)) cur = Q.shift(); if (cur) w.postMessage({ kind: cur.kind, id: cur.id, data: cur.data, lo: cur.lo }); else w.terminate(); };
    w.onmessage = (e) => { if (e.data.err) return fail(e.data.err); done[cur.id].ok(e.data.r); next(); }; w.onerror = (e) => fail(e.message); next();
  }
  return (started = out);
}
